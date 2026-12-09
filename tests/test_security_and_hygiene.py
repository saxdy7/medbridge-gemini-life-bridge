"""Security headers, upload limits, zero-disk-storage, and repository hygiene tests."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import MAX_FILE_BYTES, MAX_FILES, app

REPO_ROOT = Path(__file__).resolve().parent.parent
client = TestClient(app)


class TestSecurityHeaders:
    def test_api_and_health_security_headers(self):
        for path in ("/health", "/api/demo-cases"):
            res = client.get(path)
            assert res.status_code == 200
            assert "no-store" in res.headers.get("cache-control", "").lower()
            assert res.headers.get("x-content-type-options") == "nosniff"
            assert res.headers.get("x-frame-options") == "DENY"
            assert res.headers.get("referrer-policy") == "no-referrer"

    def test_root_security_headers(self):
        res = client.get("/")
        assert res.status_code == 200
        assert res.headers.get("x-content-type-options") == "nosniff"
        assert res.headers.get("x-frame-options") == "DENY"

    def test_cors_allows_local_nextjs_dev_origin(self):
        res = client.get("/health", headers={"Origin": "http://localhost:3000"})
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"

    def test_root_serves_nextjs_export_and_static_chunks(self):
        res = client.get("/")
        assert res.status_code == 200
        assert "/_next/" in res.text
        match = re.search(r'/_next/static/[^"\']+\.(?:css|js)', res.text)
        assert match is not None, "Expected a /_next/static asset link in Next.js index.html"
        asset_res = client.get(match.group(0))
        assert asset_res.status_code == 200


class TestUploadGuards:
    def test_rejects_oversized_file_over_5mb(self):
        oversized = b"A" * (MAX_FILE_BYTES + 1024)
        res = client.post(
            "/api/analyze",
            data={"demo_case_id": "en_polypharmacy", "language": "en"},
            files=[("files", ("huge.png", oversized, "image/png"))],
        )
        assert res.status_code == 413

    def test_rejects_invalid_mime_type(self):
        res = client.post(
            "/api/analyze",
            data={"demo_case_id": "en_polypharmacy", "language": "en"},
            files=[("files", ("malware.exe", b"MZ\x90\x00", "application/x-msdownload"))],
        )
        assert res.status_code == 400
        assert "Unsupported file type" in res.json()["detail"]

    def test_rejects_more_than_max_files(self):
        tiny_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
        uploads = [
            ("files", (f"img_{i}.png", tiny_png, "image/png"))
            for i in range(MAX_FILES + 1)
        ]
        res = client.post(
            "/api/analyze",
            data={"demo_case_id": "en_polypharmacy", "language": "en"},
            files=uploads,
        )
        assert res.status_code == 400


class TestZeroDiskStorage:
    def test_no_user_files_written_to_disk_during_analyze_and_confirm(self, monkeypatch):
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)

        def _snapshot_files() -> set[Path]:
            excluded = {".venv", "__pycache__", ".pytest_cache", ".git", "node_modules", ".next", "out"}
            return {
                p
                for p in REPO_ROOT.rglob("*")
                if p.is_file() and not any(part in excluded for part in p.parts)
            }

        before = _snapshot_files()

        tiny_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
        analyze_res = client.post(
            "/api/analyze",
            data={"demo_case_id": "en_polypharmacy", "language": "en"},
            files=[("files", ("patient_secret_rx.png", tiny_png, "image/png"))],
        )
        assert analyze_res.status_code == 200
        analyzed = analyze_res.json()

        confirm_res = client.post(
            "/api/confirm",
            json={
                "analysis_id": analyzed["analysis_id"],
                "confirmation_token": analyzed["confirmation_token"],
                "user_confirmed": True,
                "language": "en",
                "extracted": analyzed["extracted"],
            },
        )
        assert confirm_res.status_code == 200

        after = _snapshot_files()
        assert after == before, f"Unexpected files written to disk: {after - before}"


class TestRepositoryHygieneAndSecrets:
    def test_required_project_files_exist(self):
        required = [
            "static/index.html",
            "static/styles.css",
            "static/app.js",
            "static/i18n.js",
            "frontend/package.json",
            "frontend/next.config.mjs",
            "frontend/src/app/page.tsx",
            "frontend/out/index.html",
            "Dockerfile",
            "README.md",
            ".gitignore",
            ".dockerignore",
            "requirements.txt",
        ]
        for rel in required:
            path = REPO_ROOT / rel
            assert path.exists() and path.stat().st_size > 0, f"Missing or empty required file: {rel}"

    def test_gitignore_excludes_sensitive_and_cache_paths(self):
        content = (REPO_ROOT / ".gitignore").read_text(encoding="utf-8")
        for entry in (
            ".venv",
            "__pycache__",
            ".pytest_cache",
            ".env",
            "frontend/node_modules/",
            "frontend/.next/",
            "frontend/out/",
        ):
            assert entry in content, f".gitignore missing entry: {entry}"

    def test_no_hardcoded_api_keys_in_repo(self):
        secret_patterns = [
            re.compile(r"AIza[0-9A-Za-z\-_]{30,}"),
            re.compile(r"sk-[0-9A-Za-z]{20,}"),
            re.compile(r"GEMINI_API_KEY\s*=\s*['\"]?[A-Za-z0-9_\-]{25,}['\"]?"),
        ]
        excluded_dirs = {".venv", "__pycache__", ".pytest_cache", ".git", "node_modules", ".next", "out"}
        text_extensions = {".py", ".html", ".css", ".js", ".mjs", ".ts", ".tsx", ".json", ".md", ".sh", ".ps1", ".txt", ".example"}

        for path in REPO_ROOT.rglob("*"):
            if not path.is_file():
                continue
            if any(part in excluded_dirs for part in path.parts):
                continue
            if path.name != "Dockerfile" and path.suffix not in text_extensions:
                continue
            content = path.read_text(encoding="utf-8", errors="ignore")
            for pattern in secret_patterns:
                assert not pattern.search(content), f"Potential hardcoded secret found in {path}"

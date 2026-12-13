"""Package the tracked public site and verify its local navigation before promotion."""
import hashlib
import pathlib
import subprocess
import sys
import zipfile
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote

root = pathlib.Path(__file__).resolve().parents[1]
output = pathlib.Path(sys.argv[1]).resolve()
tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=root).decode().split("\0")
allowed = {".html", ".css", ".js", ".json", ".svg", ".png", ".jpg", ".webp", ".ico", ".txt", ".xml", ".woff2"}
paths = {p for p in tracked if p and pathlib.PurePosixPath(p).suffix.lower() in allowed and
         (not "/" in p or p.startswith(("assets/", "delete-account/", ".well-known/")))}
required = {"index.html", "privacy.html", "terms-and-conditions.html", "contact.html", "styles.css"}
if not required <= paths:
    raise ValueError("Missing required site assets")

class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"href", "src"} or not value:
                continue
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path:
                continue
            p = unquote(url.path)
            target = (root / p.lstrip("/") if p.startswith("/") else page.parent / p).resolve()
            if target.is_dir():
                target /= "index.html"
            if target.relative_to(root).as_posix() not in paths:
                raise ValueError(f"Unpackaged link from {page.name}: {value}")

with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for name in sorted(paths):
        page = root / name
        if page.is_symlink():
            raise ValueError(f"Unexpected symlink: {name}")
        if page.suffix == ".html":
            Links().feed(page.read_text())
        archive.write(page, name)
print(hashlib.sha256(output.read_bytes()).hexdigest())

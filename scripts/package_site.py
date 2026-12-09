"""Package Pages assets with revision-specific names so a returning browser loads a compatible set."""
import argparse
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    target = parser.parse_args().output
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    if not re.fullmatch(r"[0-9a-f]{40,64}", revision):
        raise ValueError("Invalid Git revision")
    target.mkdir(parents=True, exist_ok=False)
    for directory in ("assets", "data", "seed"):
        shutil.copytree(ROOT / directory, target / directory)
    markup = (ROOT / "index.html").read_text()
    for suffix in ("js", "css"):
        original = f"assets/finder.{suffix}"
        versioned = f"assets/finder.{revision}.{suffix}"
        if markup.count(f'"{original}"') != 1:
            raise ValueError(f"Missing asset reference: {original}")
        shutil.copyfile(ROOT / original, target / versioned)
        markup = markup.replace(f'"{original}"', f'"{versioned}"')
    anchor = '<html lang="en">'
    if markup.count(anchor) != 1:
        raise ValueError("Missing HTML language marker")
    markup = markup.replace(anchor, f'<html lang="en" data-publication="{revision}">')
    (target / "index.html").write_text(markup)
    (target / f"index.{revision}.html").write_text(markup)


if __name__ == "__main__":
    main()

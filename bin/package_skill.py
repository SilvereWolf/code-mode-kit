"""Build or verify the small upload archive with Python's standard library."""
import argparse
import io
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / ".agents" / "skills" / "code-mode"
DEST = ROOT / "packages" / "code-mode.zip"


def package():
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        for name in ("SKILL.md", "references/pilot.md"):
            info = zipfile.ZipInfo("code-mode/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (SKILL / name).read_bytes())
    return output.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    expected = package()
    if args.check:
        if not DEST.is_file() or DEST.read_bytes() != expected:
            raise SystemExit("Package is missing or stale. Run python3 bin/package_skill.py")
    else:
        DEST.parent.mkdir(exist_ok=True)
        DEST.write_bytes(expected)
    print("Verified" if args.check else "Built", DEST.name)

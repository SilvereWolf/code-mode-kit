"""Build or verify the small upload archive with Python's standard library."""
import argparse
import io
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SKILLS = ("code-mode", "adaptive-retrieval")

def package(skill):
    src = ROOT / ".agents" / "skills" / skill
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as archive:
        for name in ("SKILL.md", "references/pilot.md"):
            info = zipfile.ZipInfo(skill + "/" + name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, (src / name).read_bytes())
    return output.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for skill in SKILLS:
        dest = ROOT / "packages" / (skill + ".zip")
        expected = package(skill)
        if args.check:
            if not dest.is_file() or dest.read_bytes() != expected:
                raise SystemExit(f"{dest.name} is missing or stale. Run python3 bin/package_skill.py")
        else:
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(expected)
        print("Verified" if args.check else "Built", dest.name)

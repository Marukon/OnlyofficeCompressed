from pathlib import Path
import subprocess
import sys

if __name__ == "__main__":
    verify = Path(__file__).with_suffix(".js")
    sys.exit(subprocess.call(["node", str(verify), *sys.argv[1:]]))

import subprocess, sys
sys.exit(subprocess.call([sys.executable, "outils/releves_concurrents.py", "--sortie", "out/r"]))

#!/usr/bin/env python3
"""Copies new releases of our public projects from GitHub to SourceForge and compares every file.

  mirror-releases.py [--dry-run]

One folder per project and version at https://sourceforge.net/projects/phantomptr/files/ . What is there
already is asked first, so a run with nothing new ends within seconds and downloads nothing. A version counts
as done when its last file is there: latest.json, or COMPLETE.txt for a project without one. Nothing is deleted.
"""
import hashlib, json, os, re, subprocess, sys, tempfile, time, urllib.request

OWNER = PROJECT = "phantomptr"
REPOS = {"ps5upload": "PS5Upload", "ps4upload": "PS4Upload", "ps3upload": "PS3Upload", "ns2bench": "NS2Bench",
         "ns2upload": "NS2Upload", "ps5term": "PS5Term", "ava1": "AVA1", "ps5drive": "PS5Drive"}
SSH = ["ssh", "-q", "-F", os.environ.get("MIRROR_SSH_CONFIG", "ssh_config")]
ROOT = f"/home/frs/project/{PROJECT}"
LAST = ("latest.json.sig", "latest.json")


def api(path):
    req = urllib.request.Request(f"https://api.github.com/{path}", headers={"Accept": "application/vnd.github+json", "User-Agent": "release-mirror"})
    if token := os.environ.get("GH_TOKEN"):
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def sftp(*commands):
    return subprocess.run(["sftp", "-q", *SSH[2:], "-b", "-", "sourceforge"], input="\n".join(commands) + "\n", capture_output=True, text=True, timeout=120)


def there(folder):
    r = sftp(f"-ls -1 {ROOT}/{folder}")
    if r.returncode:
        raise RuntimeError(f"SourceForge can't be reached: {r.stderr.strip()[-300:]}")
    return {line.rsplit("/", 1)[-1] for line in r.stdout.splitlines() if not line.startswith("sftp>")}


def fetch(url, to, tries=1, want=None):
    """Downloads `url` to `to` and gives its SHA-256; again, with a pause, until it is `want`."""
    for n in range(tries):
        if n:
            time.sleep(20 * 2 ** n)
        h = hashlib.sha256()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "release-mirror"}), timeout=120) as r, open(to, "wb") as f:
                while b := r.read(1 << 20):
                    h.update(b); f.write(b)
        except OSError as e:
            if n + 1 == tries:
                raise RuntimeError(f"{url.rsplit('/', 1)[-1]}: {e}") from e
            continue
        if want in (None, h.hexdigest()):
            break
    return h.hexdigest()


def rsync(base, paths):
    for wait in (10, 60, 0):  # goes on where a dropped connection stopped
        r = subprocess.run(["rsync", "-rt", "--partial", "--timeout=120", "-e", " ".join(SSH), "--files-from=-", f"{base}/", f"sourceforge:{ROOT}/"],
                           input="\n".join(paths) + "\n", capture_output=True, text=True)
        if r.returncode == 0:
            return
        if wait:
            time.sleep(wait)
    raise RuntimeError(f"upload: {r.stderr.strip()[-400:]}")


def mirror(repo, folder, dry):
    info = api(f"repos/{OWNER}/{repo}")
    rel = info and not info["private"] and api(f"repos/{OWNER}/{repo}/releases/latest")
    if not rel:
        return "no public release"
    tag, version = rel["tag_name"], rel["tag_name"].removeprefix("v")
    assets = {a["name"]: a for a in rel["assets"] if a["state"] == "uploaded"}
    if not assets or len(assets) != len(rel["assets"]):
        return f"{tag}: its files are still being uploaded"
    if not all(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._+-]*", n) for n in [version, *assets]):
        raise RuntimeError(f"{tag}: an odd file name")
    done = there(f"{folder}/{version}")
    names = sorted(assets, key=lambda n: (n in LAST, LAST.index(n) if n in LAST else 0, n))
    last = [n for n in names if n in LAST]
    new = [n for n in names if n not in done]
    if not new and (last or "COMPLETE.txt" in done):
        return f"{tag}: there"
    if dry:
        return f"{tag}: {len(new)} of {len(names)} files to copy"
    with tempfile.TemporaryDirectory(dir=os.environ.get("RUNNER_TEMP")) as d:
        top = f"{d}/{folder}/{version}"
        os.makedirs(top)
        sums = {}
        for n in names:
            sums[n] = fetch(assets[n]["browser_download_url"], f"{top}/{n}", tries=3)
            digest = (assets[n].get("digest") or "").removeprefix("sha256:")
            if digest and digest != sums[n]:
                raise RuntimeError(f"{n}: not what GitHub says it is")
        first = [n for n in names if n not in LAST]
        rsync(d, [f"{folder}/{version}/{n}" for n in first])
        # As a user gets them. Only then the file that makes this version count.
        for n in first:
            url = f"https://downloads.sourceforge.net/project/{PROJECT}/{folder}/{version}/{n}"
            if fetch(url, f"{d}/back", tries=5, want=sums[n]) != sums[n]:
                raise RuntimeError(f"{n}: the copy on SourceForge is not the same")
        if last:
            for n in last:
                rsync(d, [f"{folder}/{version}/{n}"])
            # The app looks for the newest version at the top of its folder: the signature before the list it belongs to.
            if set(LAST) <= set(last):
                for n in LAST:
                    os.link(f"{top}/{n}", f"{d}/{folder}/{n}")
                    rsync(d, [f"{folder}/{n}"])
        else:
            with open(f"{top}/COMPLETE.txt", "w") as f:
                f.write("".join(f"{s}  {n}\n" for n, s in sorted(sums.items())))
            rsync(d, [f"{folder}/{version}/COMPLETE.txt"])
    return f"{tag}: {len(names)} files copied and compared"


def main():
    dry, failed = "--dry-run" in sys.argv, []
    for repo, folder in REPOS.items():
        try:
            print(f"{folder}: {mirror(repo, folder, dry)}", flush=True)
        except (RuntimeError, OSError, subprocess.SubprocessError) as e:
            print(f"::warning::{folder}: {e}", flush=True)
            failed.append(folder)
    # The next run tries again by itself. Only the first one in each six hours fails, and with it sends a mail.
    now = time.gmtime()
    if failed and (dry or os.environ.get("BY_HAND") == "true" or (now.tm_hour % 6 == 0 and now.tm_min < 30)):
        sys.exit("not copied: " + ", ".join(failed))


main()

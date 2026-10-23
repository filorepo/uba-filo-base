"""Git baseline and file-scoped publication for the Markdown editor."""
from pathlib import Path
import subprocess


def checkpoint(root: Path, source: Path) -> dict:
    def git(*args):
        return subprocess.run(["git", "-C", str(root), *args], capture_output=True, timeout=8)

    top = git("rev-parse", "--show-toplevel")
    if top.returncode:
        return {"available": False, "reason": "El archivo no pertenece a un repositorio Git"}
    git_root = Path(top.stdout.decode().strip()).resolve()
    relative = source.resolve().relative_to(git_root).as_posix()
    head = git("rev-parse", "--verify", "HEAD")
    if head.returncode:
        return {"available": True, "tracked": False, "commit": None, "content": ""}
    revision = head.stdout.decode().strip()
    ahead = git("log", "--format=%H", "@{upstream}..HEAD", "--", relative)
    pending_push = ahead.returncode == 0 and bool(ahead.stdout.strip())
    entry = f"{revision}:{relative}"
    exists = git("cat-file", "-e", entry)
    if exists.returncode:
        return {"available": True, "tracked": False, "commit": revision, "content": "", "pending_push": pending_push}
    data = git("show", entry)
    if data.returncode:
        raise ValueError("No se pudo leer la versión de Git")
    if len(data.stdout) > 8_000_000:
        raise ValueError("La versión de Git supera el límite de 8 MB")
    return {"available": True, "tracked": True, "commit": revision, "content": data.stdout.decode("utf-8"), "pending_push": pending_push}


def publish(root: Path, source: Path, revision: str) -> dict:
    """Commit one saved file and push only its branch, preserving other staging."""
    import hashlib
    import os
    from storage import file_lock

    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GIT_LITERAL_PATHSPECS": "1"}

    def git(*args, timeout=10, input=None):
        return subprocess.run(["git", "-C", str(root), *args], capture_output=True,
                              timeout=timeout, env=env, input=input)

    def value(*args):
        result = git(*args)
        if result.returncode:
            raise ValueError("No se pudo comprobar el estado del repositorio Git")
        return result.stdout.decode().strip()

    top = value("rev-parse", "--show-toplevel")
    relative = source.resolve().relative_to(Path(top).resolve()).as_posix()
    git_dir = Path(value("rev-parse", "--absolute-git-dir"))
    with file_lock(git_dir / "viewer-markdown-publish"), file_lock(source):
        if hashlib.sha256(source.read_bytes()).hexdigest() != revision:
            raise ValueError("El archivo cambió en disco. Recargá antes de publicar; tu borrador se conserva")
        branch = git("symbolic-ref", "--quiet", "--short", "HEAD")
        if branch.returncode:
            raise ValueError("Para publicar hace falta una rama Git activa")
        branch = branch.stdout.decode().strip()
        remote = git("config", "--get", f"branch.{branch}.remote")
        merge = git("config", "--get", f"branch.{branch}.merge")
        if remote.returncode or merge.returncode or remote.stdout.strip() == b".":
            raise ValueError("Configurá un remoto y una rama upstream antes de publicar desde el viewer")
        remote, merge = remote.stdout.decode().strip(), merge.stdout.decode().strip()
        if not merge.startswith("refs/heads/") or remote.startswith("-"):
            raise ValueError("La rama upstream no es válida para publicar")
        upstream = value("rev-parse", "--verify", "@{upstream}")
        if git("merge-base", "--is-ancestor", upstream, "HEAD").returncode:
            raise ValueError("La rama upstream tiene cambios pendientes de integrar. Resolvelos en Git antes de publicar")
        for marker in ("MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply"):
            if Path(value("rev-parse", "--path-format=absolute", "--git-path", marker)).exists():
                raise ValueError("Terminá la operación Git en curso antes de publicar")
        if git("ls-files", "--unmerged").stdout:
            raise ValueError("Resolvé los conflictos de Git antes de publicar")

        def pending():
            commits = value("rev-list", f"{upstream}..HEAD").splitlines()
            for commit in commits:
                if len(value("rev-list", "--parents", "-n", "1", commit).split()) != 2:
                    raise ValueError("Hay merges pendientes de push. Publicalos desde Git antes de usar este botón")
                names = git("diff-tree", "--no-commit-id", "--name-only", "--no-renames", "-r", "-z", commit)
                if names.returncode or any(name != relative.encode() for name in names.stdout.split(b"\0") if name):
                    raise ValueError("Hay commits pendientes que incluyen otros archivos. Publicalos desde Git antes de usar este botón")
            return commits

        pending()
        previous = value("rev-parse", "HEAD")
        tracked = git("cat-file", "-e", f"HEAD:{relative}").returncode == 0
        changed = not tracked or git("diff", "--quiet", "HEAD", "--", relative).returncode != 0
        created = False
        if changed:
            old_entry = git("ls-files", "--stage", "-z", "--", relative).stdout
            try:
                if git("add", "--", relative).returncode:
                    raise ValueError("No se pudo preparar este archivo para el commit")
                result = git("commit", "--only", "-m", f"Actualizar {relative}", "--", relative, timeout=30)
                if result.returncode:
                    raise ValueError("No se pudo crear el commit. Revisá la identidad de Git y los hooks del repositorio")
                created = True
            except (ValueError, subprocess.TimeoutExpired):
                if value("rev-parse", "HEAD") == previous:
                    git("update-index", "--force-remove", "--", relative)
                    if old_entry:
                        git("update-index", "-z", "--index-info", input=old_entry)
                raise
        commit = value("rev-parse", "HEAD")
        try:
            commits = pending()  # Also check the result of hooks before any push.
            if not commits:
                return {"ok": True, "commit": commit, "created": False, "pushed": False, "message": "Sin cambios pendientes de publicar"}
            result = git("-c", "push.followTags=false", "push", "--porcelain", remote, f"{commit}:{merge}", timeout=45)
            if result.returncode:
                raise ValueError("No se pudo hacer push. Revisá la conexión, los permisos y el estado del remoto")
        except (ValueError, subprocess.TimeoutExpired) as exc:
            return {"ok": False, "commit": commit, "created": created, "pushed": False,
                    "error": f"El commit {commit[:8]} quedó local. {str(exc) if isinstance(exc, ValueError) else 'El push excedió el tiempo disponible'}. Podés reintentar sin crear otro commit"}
        return {"ok": True, "commit": commit, "created": created, "pushed": True, "message": f"Publicado · {commit[:8]}"}

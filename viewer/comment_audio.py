"""Read-only Markdown snapshot of comments, with a separate permanent TTS key."""
from dataclasses import dataclass
import re
import hashlib
import json


@dataclass(frozen=True)
class CommentSource:
    text: str
    comment_ids: tuple = ()

    @property
    def projection_hash(self):
        return hashlib.sha256(json.dumps([self.comment_ids, self.text], ensure_ascii=False).encode()).hexdigest()

    def read_text(self, encoding="utf-8"):
        return self.text


def comment_audio_source(source, annotations):
    import markdown
    from bs4 import BeautifulSoup

    document = BeautifulSoup(markdown.markdown(source.read_text(encoding="utf-8"), extensions=["tables", "fenced_code"]), "html.parser").get_text()
    # Whitespace differs slightly between Markdown renderers; preserve quote context.
    document = re.sub(r"\s+", " ", document)
    def position(annotation):
        quote = re.sub(r"\s+", " ", annotation.get("quote", ""))
        prefix = re.sub(r"\s+", " ", annotation.get("prefix", ""))
        suffix = re.sub(r"\s+", " ", annotation.get("suffix", ""))
        if not quote:
            return float("inf")
        hits = [m.start() for m in re.finditer(re.escape(quote), document)]
        scores = [(i, (3 if prefix and document[:i].endswith(prefix) else 1 if prefix and document[:i].endswith(prefix[-16:]) else 0) + (3 if suffix and document[i+len(quote):].startswith(suffix) else 1 if suffix and document[i+len(quote):].startswith(suffix[:16]) else 0)) for i in hits]
        scores.sort(key=lambda pair: -pair[1])
        return scores[0][0] if scores and (len(scores) == 1 or scores[0][1] > scores[1][1]) else float("inf")
    comment_ids = {a.get("id") for a in annotations if a.get("type") == "comment"}
    comments = sorted((a for a in annotations
                       if a.get("type") == "comment"
                       and not (a.get("parent_id") and a.get("parent_id") in comment_ids)),
                      key=lambda a: (not bool(a.get("pinned")), position(a), a.get("order", 0), a.get("created", ""), a.get("id", "")))
    if not any(str(a.get("comment", "")).strip() for a in comments):
        return CommentSource("")
    return CommentSource("# Comentarios\n\n" + "\n\n".join(
        f"## {'Apertura · ' if a.get('pinned') else ''}{a.get('title') or f'Comentario {i + 1}'}\n\n{a.get('comment') or '(sin texto)'}" for i, a in enumerate(comments)
    ), tuple(a.get("id", "") for a in comments))

"""Read-only Markdown snapshot of comments, with a separate permanent TTS key."""
from dataclasses import dataclass
import re


@dataclass(frozen=True)
class CommentSource:
    text: str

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
        return min(hits, key=lambda i: -(int(bool(prefix) and document[:i].endswith(prefix)) + int(bool(suffix) and document[i+len(quote):].startswith(suffix)))) if hits else float("inf")
    comments = sorted((a for a in annotations if a.get("type") == "comment"), key=position)
    if not any(str(a.get("comment", "")).strip() for a in comments):
        return CommentSource("")
    return CommentSource("# Comentarios\n\n" + "\n\n".join(
        f"## Comentario {i + 1}\n\n{a.get('comment') or '(sin texto)'}" for i, a in enumerate(comments)
    ))

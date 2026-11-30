"""Parse the CV (markitdown output of VeliogluHA_CV_current.docx) into structured
publication / presentation records. Used by build_content.py."""
import re, subprocess, sys, os

# the CV sits next to the site folder: <parent>/VeliogluHA_CV_current.docx
DEFAULT_DOCX = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "VeliogluHA_CV_current.docx"))

def cv_markdown(docx=DEFAULT_DOCX):
    return subprocess.run(["markitdown", docx], capture_output=True, text=True, check=True).stdout

def clean(s):
    s = re.sub(r"\[\*?<?u?>?(.*?)<?/?u?>?\*?\]\((.*?)\)", r"\2", s)   # [text](url) -> url
    s = re.sub(r"</?u>", "", s)
    s = s.replace("**", "").replace("\\*", "*").replace("\\_", "_")
    s = re.sub(r"(?<!\w)\*(?!\s)([^*]+?)\*(?!\w)", r"\1", s)        # *italic*
    s = re.sub(r"<(https?://[^>]+)>", r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s

DOI_RE = re.compile(r"10\.\d{4,9}/[^\s<>\]\)]+", re.I)

def find_doi(s):
    m = DOI_RE.search(s)
    if not m:
        return None
    d = m.group(0).rstrip(".,;")
    return d

def section(md, start, end):
    i = md.index(start); j = md.index(end, i)
    return md[i:j]

def numbered(block):
    items = re.findall(r"^\s*\d+\.\s+(.*)$", block, flags=re.M)
    return [clean(x) for x in items]

if __name__ == "__main__":
    md = cv_markdown()
    pubs = numbered(section(md, "**PUBLICATIONS", "**BOOK CHEAPTER**"))
    pres = numbered(section(md, "**POSTER & ORAL", "**OTHERS**"))
    print(len(pubs), "pubs;", len(pres), "presentations")
    for i, p in enumerate(pubs, 1):
        print(i, "|", p[:400]); print("   doi:", find_doi(p))

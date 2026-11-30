"""Build assets/js/content-data.js (publications, chapter, presentations) from the CV.

Source of truth: VeliogluHA_CV_current.docx (Halil's master CV). Authors, years,
titles and DOIs are parsed from it; journal names/volumes are cleaned by hand
below (CV typos fixed on the site are listed in FIXES).
Run:  python3 tools/build_content.py [path/to/cv.docx]
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from parse_cv import cv_markdown, section, numbered, find_doi, DEFAULT_DOCX

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "js", "content-data.js")

# Clean venue strings, in CV order (1..50)
VENUES = [
 "Bezmialem Science, 8(2), 182–189",
 "Journal of Clinical Neuroscience, 78, 215–221",
 "Journal of Clinical Neuroscience, 84, 82–90",
 "Neurobiology of Learning and Memory, 180, 107410",
 "NeuroReport, 32(12), 1027–1034",
 "Bezmialem Science, 9(4), 503–511",
 "Clinical EEG and Neuroscience, 54(1), 82–90",
 "Revista Romana de Medicina de Laborator, 30(1), 9–18",
 "mSystems, 7(1), e0000422",
 "Frontiers in Neuroscience, 16, 798558",
 "Endocrine, Metabolic & Immune Disorders – Drug Targets, 22(4), 415–424",
 "Scientific Reports, 12(1), 8024",
 "Frontiers in Cellular Neuroscience, 16, 845832",
 "Biomedicine & Pharmacotherapy, 155, 113771",
 "Psychogeriatrics",
 "Alzheimer's & Dementia",
 "Human Brain Mapping",
 "Biomedicine & Pharmacotherapy, 159, 114161",
 "Biomedicine & Pharmacotherapy, 160, 114287",
 "Translational Neurodegeneration, 12(1), 4",
 "Journal of Psychiatric Research",
 "Gerontology, 69(9), 1104–1112",
 "Journal of Medical Virology, 95(9), e29072",
 "Frontiers in Cellular Neuroscience, 17, 1195303",
 "CNS Neuroscience & Therapeutics, 30(1), e14564",
 "Alzheimer's & Dementia: Translational Research & Clinical Interventions, 10(1), e12450",
 "Brain and Behavior, 14(5), e3533",
 "Archives of Neuropsychiatry (Nöro Psikiyatri Arşivi), 61(2), 189–192",
 "Translational Psychiatry, 14(1), 264",
 "Journal of Psychiatric Research, 177, 147–152",
 "CNS Neuroscience & Therapeutics, 30(10), e70062",
 "NeuroImage, 305, 120961",
 "Brain Communications, 7(1), fcae478",
 "Anatolian Clinic Journal of Medical Sciences, 30(1), 62–70",
 "Brain and Behavior, 15(3), e70387",
 "Haydarpaşa Numune Medical Journal, 65(1), 68–75",
 "Schizophrenia Bulletin, sbaf021",
 "Scientific Reports, 15(1), 23123",
 "iScience, 28(11), 113850",
 "Archives of Neuropsychiatry (Nöro Psikiyatri Arşivi), 62(4), 310–314",
 "Biological Psychiatry, 99(2), 134–141",
 "Translational Psychiatry, 15(1), 335",
 "Brain and Behavior, 15(10), e70921",
 "Psychiatry Research: Neuroimaging, 358, 112179",
 "Neuropsychologia",
 "Biological Psychiatry: Cognitive Neuroscience and Neuroimaging",
 "Frontiers in Behavioral Neuroscience, 20, 1821101",
 "Neuroscience of Consciousness, 2026(1), niag038",
 "Scientific Reports",
 "Scientific Reports",
]

# Entries whose CV line does not follow "Authors. (Year): Title. Journal" (1-based)
IRREGULAR = {
 9:  ("Yıldırım S, Nalbantoğlu ÖU, Bayraktar A, Ercan FB, Gündoğdu A, Velioglu HA, Göl MF, Soylu AE, Koç F, Gülpınar EA, Kadak KS, Arıkan M, Mardinoğlu A, Koçak M, Köseoğlu E, Hanoğlu L",
      2022, "Stratification of the Gut Microbiota Composition Landscape across the Alzheimer's Disease Continuum in a Turkish Cohort"),
 31: ("Sahin S, Velioglu HA#, Yulug B, Bayraktaroglu Z, Yildirim S, Hanoglu L", 2024,
      "Parietal memory network and memory encoding versus retrieval impairments in PD-MCI patients: A hippocampal volume and cortical thickness study"),
 36: ("Velioğlu HA, Güler EM", 2025,
      "Comparative Analysis of Oxidative Stress, Inflammatory Markers, and Neurotrophic Factors in Healthy Controls, Vascular Dementia, and Alzheimer's Dementia"),
}

# Typos in the CV that are corrected on the website (index: (old, new))
FIXES = {
 37: ("Connectivit and", "Connectivity and"),
 28: ("N-Acetlaspartate", "N-Acetylaspartate"),
 44: ("parkinson's", "Parkinson's"),
}
AUTHOR_FIXES = {8: ("Bakaris S. Velioglu", "Bakaris S, Velioglu"), 20: ("Coskun, E", "Coskun E"),
                8.1: ("Yulug, B", "Yulug B")}

STD = re.compile(r"^(?P<a>.+?)\.?\s*\((?P<y>\d{4})\)\s*[:.]?\s*(?P<r>.+)$")

def split_title(rest):
    m = re.search(r"[.?](?=\s)", rest)
    t = rest[: m.end()] if m else rest
    return t.rstrip(".").strip()

def role(authors):
    a = authors.strip()
    if re.search(r"Velio[gğ]lu HA\s*\*", a):
        return "senior"
    if re.search(r"Velio[gğ]lu HA\s*#", a):
        return "cofirst"
    if re.match(r"Velio[gğ]lu HA", a):
        return "first"
    return "co"

def build_pubs(md):
    raw = numbered(section(md, "**PUBLICATIONS", "**BOOK CHEAPTER**"))
    assert len(raw) == 50, len(raw)
    pubs = []
    for i, s in enumerate(raw, 1):
        for k, (o, n) in AUTHOR_FIXES.items():
            if int(k) == i:
                s = s.replace(o, n)
        if i in IRREGULAR:
            a, y, t = IRREGULAR[i]
        else:
            m = STD.match(s)
            assert m, (i, s)
            a, y, t = m.group("a"), int(m.group("y")), split_title(m.group("r"))
        if i in FIXES:
            o, n = FIXES[i]; assert o in t, (i, t); t = t.replace(o, n)
        t = t.replace("’", "'")
        doi = find_doi(s)
        assert doi and re.match(r"^10\.\d{4,9}/\S+$", doi), (i, doi)
        pubs.append({"n": i, "authors": a.strip().rstrip("."), "year": int(y), "title": t,
                     "venue": VENUES[i - 1], "doi": doi, "role": role(a), "type": "article"})
    return pubs

PRES_VENUES = {
 1: "13th National Neuroscience Congress, Konya (abstract P-109)",
 2: "6th International Conference on Transcranial Brain Stimulation, Göttingen",
 3: "16th National Neuroscience Congress, Istanbul",
 4: "25th Annual Meeting of the Organization for Human Brain Mapping (OHBM), Rome · poster Th044",
 5: "25th Annual Meeting of the Organization for Human Brain Mapping (OHBM), Rome · poster Th100",
 6: "Clinical Neurophysiology, 131(4), e32",
 7: "FENS 2020 Virtual Forum · e-poster",
 8: "FENS 2020 Virtual Forum · e-poster",
 9: "26th National and 1st International Pharmacology Congress, pp. 166–167",
 10: "10th MindBrainBody Symposium",
 11: "62nd Annual Meeting of the American College of Neuropsychopharmacology (ACNP) · Neuropsychopharmacology 48(S1), 383–384",
 12: "Alzheimer's Association International Conference (AAIC) Neuroscience Next",
 13: "10th Congress of the European Academy of Neurology, Helsinki",
 14: "2024 NYC Neuromodulation Conference, New York",
 15: "ACNP 63rd Annual Meeting · Neuropsychopharmacology 49, 418–594",
 16: "Society of Biological Psychiatry (SOBP) 2024 Annual Meeting",
 17: "Neuropsychopharmacology 51 (Suppl 1)",
 18: "Biological Psychiatry 99(10), S377",
 19: "Biological Psychiatry 99(10), S383",
}
PRES_IRREG = {3: ("Velioglu HA, Bayraktaroğlu Z, Toprak G, Yamanoğlu M, Kadak K, Hanoğlu L", 2018,
                  "The effect of lateral parietal cortex TMS stimulation on memory functions in patients with Alzheimer disease"),
              12: ("Dudukcu EZ, Velioglu HA", 2024,
                   "Unveiling the Network: A Meta-Analytic Exploration of Amygdala and vmPFC Connectivity"),
              9: ("Gokce M, Bektay MY, Velioglu HA, Guler EM", 2021,
                  "Association of Plasma Diazepam Binding Inhibitor with Inflammatory, Oxidative Stress and Neurodegenerative Markers in Alzheimer's Disease"),
              13: ("Aydin F, Yilmaz S, Velioglu HA, Guntekin B, Hanoglu L", 2024,
                   "Investigation of functional brain dynamics in Alzheimer's disease with short-term TMS stimulation on the DLPFC and EEG"),
              10: ("Dudukcu EZ, Velioglu HA, Hanoglu L", 2023,
                   "Modeling the Physiopathology of Capgras Syndrome: a Virtual Lesion Study")}
TALKS = [  # (kind, year, Turkish title, English title, venue)
 ("Oral", 2012, "Doğal Üremeye Biyoteknolojik Müdahale: Yardımcı Üreme Teknikleri ve Eleştirileri", "Biotechnological Intervention to Natural Reproduction: Assisted Reproductive Techniques and Criticisms", "Beşikçizade Center for Medical Humanities, Human Nature Symposium, Istanbul · 29 Dec 2012"),
 ("Oral", 2013, "Bilincin Düşsel Yolculuğu: Uyku ve Değişen Bilinç Durumları", "Dream Journey of Consciousness: Sleep and Altered States of Consciousness", "The Foundation for Sciences and Arts, 24th Student Symposium, Istanbul · 4 May 2013"),
 ("Oral", 2019, "Alzheimer Hastalığı Modelinde TMS'nin Lateral Posterior Parietal Korteks ve Hipokampus Fonksiyonel Bağlantısallığı Üzerine Etkisi", "Effect of TMS on Lateral Posterior Parietal Cortex and Hippocampus Functional Connectivity in Alzheimer Disease Model", "20th National Anatomy Congress, Istanbul Medipol University · 30 Aug 2019"),
 ("Invited", 2017, "Rüya Bilimine Giriş", "Introduction to Dream Science", "The Foundation for Sciences and Arts, 2017 Spring Seminars, Istanbul · March 2017"),
 ("Invited", 2018, "Rüyanın İşlevi ve Lusid Rüyalar", "The Function of Dreams and Lucid Dreams", "Istanbul Medipol University, Department of Psychology, 3rd Psychology Days · 11 Mar 2018"),
 ("Invited", 2019, "Rüya Bilimi II: Bilimsel Rüya Kuramları", "Dream Science II: Scientific Dream Theories", "The Foundation for Sciences and Arts, 2019 Spring Seminars, Istanbul · March 2019"),
 ("Invited", 2019, "Uyku ve Kognitif Plastisite", "Sleep and Cognitive Plasticity", "Marmara University Faculty of Health Sciences, Multidisciplinary Perspective on Neuroplasticity Symposium · 25 Apr 2019"),
 ("Invited", 2019, "Poster ve Bildiri Sunumu Nasıl Hazırlanır?", "How to Prepare a Poster and Paper Presentation", "Beşikçizade Center for Medical Humanities, Istanbul · 11 May 2019"),
 ("Invited", 2019, "İnmede Nöromodülasyon", "Neuromodulation in Stroke", "Istanbul Medipol University Faculty of Health Sciences, Step by Step Stroke Symposium · 9 Dec 2019"),
 ("Invited", 2019, "Poster ve Sözlü Bildiri Hazırlığı ve Sunum Teknikleri", "Poster and Oral Presentation: Preparation and Techniques", "Hayat Academy, Ankara Article and Biostatistics Workshop · 12 Oct 2019"),
]

def build_pres(md):
    raw = numbered(section(md, "**POSTER & ORAL", "**OTHERS**"))
    assert len(raw) == 29, len(raw)
    out = []
    for i, s in enumerate(raw[:19], 1):
        if i in PRES_IRREG:
            a, y, t = PRES_IRREG[i]
        else:
            m = STD.match(s); assert m, (i, s)
            a, y, t = m.group("a"), int(m.group("y")), split_title(m.group("r"))
        t = t.replace("’", "'")
        d = find_doi(s)
        out.append({"kind": "Abstract", "authors": a.strip().rstrip("."), "year": int(y), "title": t,
                    "venue": PRES_VENUES[i], "doi": d, "role": role(a)})
    for kind, y, tr, en, v in TALKS:
        out.append({"kind": kind, "authors": "Velioglu HA", "year": y, "title": en, "titleTr": tr, "venue": v, "doi": None, "role": ""})
    assert len(out) == 29
    return out

CHAPTER = {"authors": "Velioğlu HA", "year": 2025, "title": "Transcranial Magnetic Stimulation Applications in Alzheimer's Disease",
           "venue": "In: Hanoğlu L (ed.), From Neuroscience Laboratory to Neurology Clinic, 1st ed. Ankara: Türkiye Klinikleri; pp. 59–69",
           "doi": "10.5336/978-625-395-683-7_p59", "role": "first", "type": "chapter"}

if __name__ == "__main__":
    md = cv_markdown(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_DOCX)
    pubs, pres = build_pubs(md), build_pres(md)
    # People's names are written without Turkish letters everywhere on the site (2026-11-30, Halil's choice):
    # the CV mixes "Hanoğlu L" and "Hanoglu L" for the same person, so author lists are made plain ASCII.
    # Titles and venues keep their Turkish letters.
    TR = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    for rec in pubs + pres + [CHAPTER]:
        rec["authors"] = rec["authors"].translate(TR)
    CHAPTER["venue"] = CHAPTER["venue"].replace("Hanoğlu L", "Hanoglu L")
    data = {"generated": "from VeliogluHA_CV_current.docx", "articles": pubs, "chapter": CHAPTER, "presentations": pres}
    with open(OUT, "w") as fh:
        fh.write("/* Generated by tools/build_content.py from the CV. Edit the CV (or the overrides in the script), not this file. */\n")
        fh.write("window.SITE_CONTENT=" + json.dumps(data, ensure_ascii=False, indent=0) + ";\n")
    from collections import Counter
    print("articles", len(pubs), Counter(p["role"] for p in pubs), "years", Counter(p["year"] for p in pubs))
    print("presentations", len(pres), Counter(p["kind"] for p in pres))
    for p in pubs: print(p["n"], p["year"], p["role"], "|", p["title"][:90], "|", p["doi"])

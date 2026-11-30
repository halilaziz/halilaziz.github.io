"""Static fallback image for browsers without WebGL: fsaverage5 pial, left lateral,
default-mode network (Yeo 2011) as a hot overlay on sulcal depth."""
import os, numpy as np, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import nibabel.freesurfer as fs
from nilearn import plotting

FS = os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.0.0")
S = os.path.join(FS, "subjects", "fsaverage5")
OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "img", "brain-poster.png")
coords, faces = fs.read_geometry(os.path.join(S, "surf", "lh.pial"))
sulc = fs.read_morph_data(os.path.join(S, "surf", "lh.sulc"))
lab, _, _ = fs.read_annot(os.path.join(S, "label", "lh.Yeo2011_7Networks_N1000.annot"))
dmn = (lab == 7).astype(float)
# smooth a little over the mesh so the overlay looks like a stat map
nb = [[] for _ in range(len(coords))]
for a, b, c in faces:
    nb[a] += [b, c]; nb[b] += [a, c]; nb[c] += [a, b]
x = dmn.copy()
for _ in range(4):
    x = 0.5 * x + 0.5 * np.array([x[n].mean() for n in nb])
rng = np.random.default_rng(3); noise = rng.random(len(x))
for _ in range(20):
    noise = 0.5 * noise + 0.5 * np.array([noise[n].mean() for n in nb])
noise = (noise - noise.min()) / (noise.max() - noise.min())
stat = x * (0.4 + 1.2 * noise) * 6
fig = plt.figure(figsize=(8, 6), facecolor="#05080f")
plotting.plot_surf_stat_map((coords, faces), stat, bg_map=sulc, hemi="left", view="lateral",
                            threshold=2.3, cmap="hot", colorbar=False, figure=fig,
                            bg_on_data=True)
for ax in fig.axes:
    ax.set_facecolor("#05080f")
    for a in ("xaxis", "yaxis", "zaxis"):
        if hasattr(ax, a):
            getattr(ax, a).set_pane_color((0.02, 0.03, 0.06, 1.0))
fig.savefig(OUT, dpi=110, facecolor="#05080f", bbox_inches="tight", transparent=False, pad_inches=0)
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")

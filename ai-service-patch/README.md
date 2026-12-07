# YOLOE patch for `astrox-ai-service-object-detection-cloud`

The website sends threat prompts (`elephant, tiger, leopard, …`) to the AI
service's `POST /detect`. This patch teaches that service to answer them with
YOLOE. It could not be pushed from the build session (no GitHub App access to
the `astrox-aerospace` organization), so it is shipped here.

## Apply

```bash
cd astrox-ai-service-object-detection-cloud
git checkout -b feature/yoloe-prompt-detection
git am /path/to/madukkarai-detection/ai-service-patch/0001-yoloe-prompt-detection.patch
pip install -r requirements.txt
# On the Jetson (keeps JetPack's torch):
#   pip install --no-deps git+https://github.com/ultralytics/CLIP.git ftfy regex
```

What it changes: adds `prompt_detector.py`; `/detect` accepts optional `prompt`
and `conf` form fields (no prompt = your trained model, unchanged); `/health`
reports YOLOE status. First prompt request downloads `yoloe-11s-seg.pt` and the
~570 MB MobileCLIP text encoder from GitHub releases.

## Measured on sample photos (ImageNet samples, CPU, `yoloe-11s-seg.pt`)

The website sends YOLOE exactly the classes typed in the Detect box, then applies
its per-animal thresholds. Default box: `elephant, tiger, leopard, gaur, wild boar`.

| Photo | Result | Alert |
|---|---|---|
| Indian elephant | 4 × elephant, 0.43–0.70 | critical ✅ |
| Tiger | tiger | high ✅ |
| Leopard | leopard | high ✅ |
| Wild boar | gaur 0.77 | medium (right level, wrong name) |
| Water buffalo | gaur 0.84 | medium ❌ false alarm |
| Bison | gaur 0.84 + elephant 0.56 | critical ❌ false alarm |
| Horses | gaur below threshold | none ✅ |
| Giraffe | nothing | none ✅ |

YOLOE has to choose among the typed names, so an animal that was not typed can
take the nearest one. Typing the local look-alikes too (`water buffalo, cow, horse`)
gives them their own name; they are not threat animals, so they raise no alarm.

Speed: first request ~14 s (model load), then ~0.1–0.2 s per image on CPU.

`yoloe-11l-seg.pt` (set `YOLOE_WEIGHTS`) was much stronger on elephant 0.93 /
leopard 0.53 / tiger 0.62, but mislabelled the wild boar as cow/gaur. Test both
on real Madukkarai footage (night, thermal, drone altitude) before relying on
either; these were daytime ground-level photos.

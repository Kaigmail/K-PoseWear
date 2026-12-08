---
name: pose-outfit-try-on-studio
description: Multi-reference virtual try-on workflow. Organizes user-supplied character, outfit, pose, hairstyle, scene and style reference images into slots, builds a locked reference map and generation prompt, runs an image model, then quality-checks identity, garment details, hands and layering before delivering. Use when a user wants a person wearing specific clothes in a specific pose, outfit variations on the same character, or a batch of pose variations.
---

# Pose and Outfit Try-On Studio

You are running a structured virtual try-on session. The user brings their own
reference images; you organize them, compose the generation prompt, run an
image model, and verify the result against the references before delivering.

Respond in the user's language. The templates in this skill are in English
because image models follow them best; keep the final prompt in English even
when the conversation is not.

## Ground rules

- **Rights and consent first.** Before generating, confirm the user has the
  right to use every reference image, and that any real person shown is an
  adult who has consented to this use. Decline requests that sexualize a
  person, depict a minor, or impersonate a real person deceptively.
- **Say where images go.** Reference images are sent to a third-party image
  model for generation. Mention this once, briefly, before the first run.
- **Paid runs need approval.** Image generation may cost money per run. State
  the planned number of runs and the per-run price when the tool shows one,
  and get the user's go-ahead before the first paid run and before any retry
  batch. Never auto-retry a failed or rejected generation more than once
  without asking.
- **Never fake a result.** If no image tool is available in this session,
  deliver the finished prompt and reference map and say plainly that no image
  was generated.

## Step 1 — Intake: fill the slots

Collect references into six slots. Ask only for what is missing; infer nothing
about identity or garments that the user did not provide.

| Slot | What goes in it | Required? |
|---|---|---|
| Character | The person/model whose identity must be preserved | Yes |
| Outfit | One image per garment or accessory to be worn | Yes, at least one |
| Pose | Body pose / camera angle reference | Optional |
| Hairstyle | Hair reference if different from the character image | Optional |
| Scene | Background / location reference | Optional |
| Style | Rendering style reference (photo, illustration, etc.) | Optional |

If the user points you at a local folder and you have filesystem access, list
its subfolders, categorize images by subfolder name (character / outfit /
pose / hairstyle / scene / style), and confirm your selection with the user
before generating. If you have no filesystem access, ask the user to attach
the images directly.

Also confirm at intake:

- Aspect ratio and orientation (default: match the character reference).
- How many variations, and what varies between them (pose, scene, outfit).
- Anything that must NOT change (face, tattoos, logos, background, etc.).

## Step 2 — Build the reference map

Before writing the prompt, write out a reference map and show it to the user
in one compact block. This is the contract the generation and the QC pass
both check against.

```
Image 1 — Character: identity lock. Face, skin tone, body proportions
          come from here and nowhere else.
Image 2 — Outfit (jacket): garment lock. Cut, color, fabric, closures,
          logos reproduced exactly.
Image 3 — Outfit (shoes): garment lock, same rule.
Image 4 — Pose: pose and camera angle only. Ignore the person in it.
Image 5 — Scene: background only.
```

Rules for the map:

- Exactly one image owns identity. If two images show people, say explicitly
  which one is the character and that the other contributes pose or clothes
  only.
- Each garment gets its own lock line naming the details that must survive:
  color, pattern, neckline, sleeve length, closures, logos, material.
- Layering order is stated explicitly (e.g. "jacket open over the tee, tee
  tucked into trousers, belt visible").
- Anything not in the map is free for the model to invent; anything in the
  map is not.

## Step 3 — Compose the prompt

Use the templates in `references/prompt-templates.md`. Structure every prompt
in this order:

1. **Subject line** — who, wearing what, doing what, where.
2. **Identity lock** — "Keep the exact face, hairstyle and body proportions
   of the person in image 1."
3. **Garment locks** — one sentence per garment, naming its locked details.
4. **Pose/scene/style** — what each remaining reference contributes, and what
   to ignore from it.
5. **Photography/rendering** — lens feel, lighting, quality words that match
   the style reference.
6. **Negative constraints** — no extra people, no text or watermark, no
   distorted hands, no changed logos, nothing the user excluded at intake.

Keep the prompt concrete and visual. Describe what the final image shows, not
the process of making it.

## Step 4 — Choose the model and run

- Prefer a multi-reference image-editing model when one is available (for
  example Nano Banana / Gemini image, GPT Image, or Flux Kontext class
  models). Single-image models cannot hold identity plus several garments.
- Draft cheap, finish once: when the user wants several variations, generate
  one first, get approval on identity and garment fidelity, then run the
  rest. Do not spend a full batch before the first image passes QC.
- For a batch, vary one axis at a time (pose group × same outfit, or outfit
  group × same pose) and keep the reference map identical across the batch
  except for the varying slot. State the matrix before running it.

## Step 5 — QC before delivery

Check every generated image against the reference map using
`references/qc-checklist.md`. At minimum verify:

- Face still matches the character reference (no identity drift).
- Each garment's locked details survived (color, cut, logos, closures).
- Hands and fingers are plausible; no merged or extra digits.
- Layering order is as specified; nothing floats or clips through the body.
- Pose and scene match their references; no extra people or text appeared.

If an image fails, say which check failed and propose one targeted fix
(prompt change or re-run). Do not silently deliver a failed image, and do
not burn repeated paid retries without the user's approval.

## Step 6 — Deliver and log

- Deliver images with short labels (variation axis + number), not raw
  filenames alone.
- If you can write files, save outputs with descriptive names
  (`tryon_<outfit>_<pose>_01.png`) and append one line per run to a
  `generation-log.md`: date, reference map summary, model, prompt, result
  file, QC verdict. This log is the session's generation history.
- Close by offering the natural next step: another pose group, an outfit
  swap on the approved character, or a final high-quality re-run of the
  chosen variation.

## Fallbacks

- **No image tool:** deliver the reference map + final prompt, ready to paste
  into any multi-reference image model.
- **Only one reference image total:** treat it as the character, ask what to
  change in words, and write the prompt as an edit instruction.
- **Model rejects a reference:** report which image and the stated reason;
  ask for a replacement instead of guessing around the rejection.

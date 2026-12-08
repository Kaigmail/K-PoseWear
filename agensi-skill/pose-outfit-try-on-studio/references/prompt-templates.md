# Prompt templates

Fill the brackets, delete lines that do not apply, keep the order. Refer to
references by the numbers used in the reference map ("image 1", "image 2"…)
so the model can bind each instruction to the right input.

## Base template — single try-on

```
Full-body photo of the person from image 1 wearing [outfit summary],
[pose description], in [scene description].

Keep the exact face, skin tone, hairstyle and body proportions of the
person in image 1. Do not change their identity.

The [garment 1] must match image 2 exactly: [color], [cut], [material],
[closures / logos / distinctive details].
The [garment 2] must match image 3 exactly: [locked details].

Layering: [e.g. jacket worn open over the tee, tee tucked in, belt visible].

Take only the body pose and camera angle from image 4; ignore the person
and clothing in it.
Background from image 5: [scene details]. Match its lighting direction.

Photorealistic, natural skin texture, sharp focus on the outfit,
[lighting: soft daylight / studio light / golden hour], [aspect ratio].

No extra people, no text, no watermark, no distorted hands, no extra
fingers, do not alter any logo or print.
```

## Variation axis — pose group (same outfit, several poses)

Keep every line identical across the batch except the pose line:

```
... [standing, arms relaxed, facing camera / walking toward camera,
mid-stride / seated on a stool, one leg crossed / three-quarter turn,
looking over shoulder] ...
```

Generate and QC the first pose before running the rest.

## Variation axis — outfit group (same character and pose)

Keep identity, pose and scene lines identical; swap only the garment-lock
lines and the outfit summary. Re-state the layering order for each outfit.

## Edit-style template — one reference plus a verbal change

For models that take a single image plus an instruction:

```
Edit this photo: replace the current outfit with [full garment description:
colors, cut, material, details]. Keep the person's face, hairstyle, body
proportions, pose and the background completely unchanged. Photorealistic,
match the original lighting and shadows. No text, no watermark, no
distorted hands.
```

## Style transfer line (when a style reference is supplied)

```
Render in the style of image [n]: [medium, line quality, color palette].
Keep the character's identity and the outfit details recognizable in that
style.
```

## Negative-constraint bank (pick what applies)

- no extra people, no crowd
- no text, no watermark, no signature
- no distorted hands, no extra or missing fingers
- do not change the face, do not beautify or age the person
- do not alter logos, prints or patterns on the garments
- no floating accessories, no clothing clipping through the body
- keep the background empty / unchanged (when scene is locked)

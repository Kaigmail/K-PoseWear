# QC checklist

Run this against the reference map before delivering any image. Report
failures by name; never deliver a failed image without saying so.

## Identity

- [ ] Face matches the character reference (features, age, expression range)
- [ ] Skin tone and body proportions unchanged
- [ ] Hairstyle matches its lock (character image or hairstyle reference)
- [ ] No second person's features blended in

## Garments

- [ ] Every locked detail survived: color, pattern, cut, neckline,
      sleeve/hem length, closures, logos and prints
- [ ] Fabric reads as the right material (denim, leather, knit, silk…)
- [ ] Layering order as specified; inner layers visible where they should be
- [ ] Nothing floats, clips through the body, or merges with skin
- [ ] Accessories (bag, hat, jewelry, shoes) present and correct

## Body and pose

- [ ] Pose matches the pose reference (limb positions, facing, camera angle)
- [ ] Hands plausible: correct finger count, natural joints, no merging
- [ ] Feet and footwear grounded; no extra or missing limbs
- [ ] Proportions natural for the character

## Scene and style

- [ ] Background matches the scene lock, or is clean where unspecified
- [ ] Lighting direction consistent between subject and scene
- [ ] Style matches the style reference (photo vs illustration, palette)
- [ ] No extra people, text, watermark or signature appeared

## Verdict

- **Pass** — deliver with its variation label.
- **Fixable** — name the failed checks, propose one targeted prompt change,
  re-run only with the user's approval if the run is paid.
- **Fail** — identity lost or garments unrecognizable; say so, and suggest
  a stronger reference (clearer face photo, flat-lay garment shot) before
  spending another run.

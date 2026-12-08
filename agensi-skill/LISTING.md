# Agensi listing 文案（不进 ZIP 包）

状态：Kai 已审定，2026-12-08 已提交 Agensi 审核（Free，v1.0.0，Pending review）。提交时表单校验禁止 listing 放外链，描述来源段去掉了 GitHub URL、只保留 K-PoseWear 项目名；创作者主页 GitHub 字段已挂 github.com/Kaigmail。示例会话待上线真跑后补，不虚构。

## Name

Pose and Outfit Try-On Studio

## Summary（简介一行）

Turn your own character, outfit and pose references into locked, QC-checked
virtual try-on images — identity and garment details held to a written
reference map.

## What it does（功能列表，选 3–6 条填）

- Organizes your reference images into character / outfit / pose / hairstyle
  / scene / style slots and confirms the selection before generating
- Builds a reference map that locks identity to one image and each garment's
  color, cut, closures and logos to its own reference
- Composes a structured generation prompt with layering order and negative
  constraints, ready for multi-reference image models
- Plans pose-group and outfit-group variation batches, approving the first
  image before spending on the rest
- Quality-checks every result for identity drift, garment fidelity, hands
  and layering, and reports failures instead of silently delivering them
- Falls back to delivering the finished prompt and reference map when no
  image tool is available

## Description

Virtual try-on fails in predictable ways: the face drifts, the jacket
changes color, the logo melts, the hands go wrong. This skill runs try-on
as a controlled process instead of a single hopeful prompt.

You bring the reference images — a character photo, the garments, and
optionally a pose, hairstyle, scene or style reference. The skill sorts
them into slots, writes a reference map that states exactly what each image
controls (identity from this one, garment details from those, pose only from
that one), composes the generation prompt from that map, and checks every
result against it before delivery: face match, garment locks, hands,
layering, scene.

It is built for batches as well as single shots: approve one image first,
then run a pose group or an outfit group with the same locks, varying one
axis at a time. If your agent has filesystem access, point it at a folder
of references organized by subfolder and it will categorize and confirm the
selection with you; otherwise just attach the images.

Good to know before you start:

- You supply all reference images; no image library is bundled.
- Generation runs on Agensi image tools and is charged per run by the
  platform; the skill states planned runs and asks before paid retries.
- Reference images are sent to the image model you choose. Only use images
  you have the rights to, of adults who have consented.
- This is a workflow skill, not an app: there is no canvas UI or gallery.
  If no image tool is available in your session, you still get the finished
  prompt and reference map to use anywhere.

### Source and attribution

This workflow is adapted from the author's local try-on workbench
K-PoseWear (https://github.com/Kaigmail/K-PoseWear), which is based on the
open-source PoseWear project (MIT License). The skill text is original to
this package and includes no third-party code or images. Not affiliated
with or endorsed by the PoseWear project.

## FAQ

**Do I need my own image-model API key?**
No. Generation runs through Agensi's image tools, charged per run. The
skill itself is free; tool runs are not.

**What images should I prepare?**
One clear character photo (face visible), one image per garment, and
optionally pose, hairstyle, scene and style references. Flat-lay or
on-model garment shots both work; clearer details lock better.

**Can it keep the same person across many outfits?**
Yes — that is the outfit-group batch: identity, pose and scene locks stay
fixed while garment locks rotate. The first image is approved before the
batch runs.

**What if the result looks wrong?**
Every image is checked against the reference map. Failures are reported by
name (identity drift, garment detail, hands, layering) with one targeted
fix proposed. Paid re-runs only happen with your approval.

**Does it include a pose or outfit library?**
No. You bring your own references, which keeps the rights clean. A folder
organized by subfolder (character / outfit / pose / scene) works well.

## Known limitations

- Results depend on the image model available in your session;
  multi-reference editing models (Nano Banana / GPT Image / Flux Kontext
  class) hold identity and garments far better than single-image models.
- Fine text, small logos and intricate patterns may still distort; the QC
  pass flags this rather than hiding it.
- No bundled image library, canvas UI, or gallery — workflow only.

## Tags / categories（提交页按可选项勾）

virtual try-on, outfit, fashion, image generation, character consistency,
pose, prompt workflow, e-commerce, lookbook

## 工具选择建议（提交页勾选，最多 10 个）

优先多参考图编辑模型：Nano Banana / Gemini image、GPT Image、Flux
Kontext 类。提交时以页面实际可选列表为准，勾 2–4 个即可，不要全勾。

## 提交操作清单（Kai 照单操作）

1. 直接打开 agensi.io 注册账号（不要点邮件里的链接），开 Creator Mode。
2. 进 Dashboard 的提交页，上传 `pose-outfit-try-on-studio.zip`。
3. 价格选 Free（免费版不需 KYC、不绑收款）。
4. 按上文填 Name / Summary / What it does / Description / FAQ / Limitations，
   上传 logo（512×512），勾标签和生图工具。
5. 预览页逐项核对：名称、简介、描述里的来源段与 GitHub 链接、免费价格。
6. 提交，等审核（平台称 24–48 小时）。结果三种：上线 / 链接被删但上线 /
   被拒。被拒把拒信发我，用 Joeri 邮件申诉或改链接重提。
7. 上线后用自己的 Agent 真跑一次出图验证，并补真实示例会话；
   顺便看创作者主页能否挂 GitHub 链接。

## 待补

- [ ] 真实示例会话（试跑一次后写，含真实提示词与结果说明）
- [ ] logo 定稿（已附方案图，Kai 选定或换）

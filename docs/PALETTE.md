# Sadhana Sang colour palette

Single source of truth for app colours. All text pairs meet WCAG AA (4.5:1) for small text.
The Tailwind `brand` scale in `frontend/tailwind.config.js` carries the brown values.

| Role | Hex | Tailwind | Use | Contrast |
|---|---|---|---|---|
| Background | `#FBF7EF` | `sandal` tints | page background | n/a |
| Surface | `#FFFFFF` | `white` | cards | n/a |
| Primary | `#8C5D3A` | `brand-600` | main buttons, active nav, links | white on it 5.6:1 |
| Primary hover / pressed | `#6E482D` | `brand-700` | pressed buttons, soft-button text | white on it 8.0:1 |
| Primary soft | `#FDF8F2` | `brand-50` | chip / secondary button backgrounds | brown text on it 7.5:1 |
| Heading and body text | `#2B120B` | `maroon-900` | titles, body | 17.6:1 |
| Secondary text | `#6B5D58` | `text-[#6B5D58]` | dates, captions, helper text | 6.3:1 on white, 5.9:1 on cream |
| Inactive nav / placeholders | `#7A6A64` | `text-[#7A6A64]` | unselected nav, input placeholders | 5.2:1 |
| Labels and eyebrows | `#8C5D3A` | `text-brand-600` | "Coming up", section eyebrows | 5.6:1 |
| Success | `#2F6B4F` | n/a | confirmations only | 6.3:1 on white |

## Rules
- No yellow/gold, blue, purple/violet or green accents. Only success confirmations use green.
- Do not use `text-maroon-900/NN` (NN < 60) or `text-stone-400` for readable text; use `#6B5D58` or `#7A6A64`.
- White text only on `#8C5D3A` or darker.
- Gradients on primary buttons: `#8C5D3A` to `#6E482D`, white text.
- Onboarding, greeting, notification prompt, guest preview and app guide use the same values.

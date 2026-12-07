# Hebrew layout

Use `Text` and `TextInput` from `components/HebrewText` in app screens and shared UI. They forward native refs and standard accessibility, interaction and font-scaling props.

- Hebrew paragraphs use `writingDirection: 'rtl'` and physical right alignment. Deliberately centered controls/counters retain centering.
- Standalone Latin text, formulas and symbol sequences retain LTR order. Latin/numeric fragments inside Hebrew display text use Unicode isolates; editable values are never modified.
- Numeric, email, URL, phone, password and code fields use LTR input direction. Web inputs also receive an explicit `dir` attribute.
- Native Text/Input use `direction: 'ltr'` for their Yoga box, independently of paragraph writing direction. React Native 0.76's iOS `RCTTextAttributes.mm` (and Fabric's `RCTAttributedTextUtils.mm`) reverses explicit left/right alignment when the text box has RTL layout direction. The explicit box direction prevents that second reversal on first launch and on devices retaining an old RTL setting.
- Existing rows are authored physically: `direction: 'ltr'` plus `flexDirection: 'row-reverse'` places the first Hebrew item at the right. Numeric/spatial boards retain `row`. Do not combine `row-reverse` with RTL Yoga direction.
- In a physical LTR **column**, a short right-aligned label still needs a right-edge container (`alignItems: 'flex-end'`) or full-width layout. `textAlign` only aligns glyphs inside the Text box; it does not position that box. Row `alignItems` instead controls the vertical axis.
- The navigation canvas is explicit LTR; the tab bar explicitly uses RTL so Home is on the right. Do not depend on `I18nManager.forceRTL(true)`, which changes only on a later native launch.

Checks: `node --test scripts/verify-hebrew-primitives.mjs scripts/verify-text-direction.mjs scripts/verify-cognitive-lab.mjs scripts/verify-reasoning-components.mjs`. Web smoke must inspect actual right edges at 320px, not only computed text alignment. Native prop tests and iOS source inspection do not replace a physical-device visual pass.


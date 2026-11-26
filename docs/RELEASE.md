# Release setup and remaining decisions

Slidepilot's free slide controls work without an account. Premium requires a Supabase account and a verified store purchase. The mobile app uses the store's displayed price; it never hardcodes a checkout price.

## 1. Set up services

1. Create a Supabase project. Run [`supabase/schema.sql`](../supabase/schema.sql) in its SQL editor. Enable email authentication and set the support email and account confirmation settings.
2. Put the project URL and publishable key in `mobile/.env` using `mobile/.env.example`. Copy `.env.example` to `.env` in the project root; the server and desktop app load that file on startup. Do **not** put the service role key in the mobile or desktop app.
3. Deploy `revenuecat-webhook` with JWT verification disabled and `delete-account` with JWT verification enabled. Set `REVENUECAT_WEBHOOK_SECRET` for the webhook and the Supabase service role key as server-side secrets. Add the public webhook URL to RevenueCat with authorization header `Bearer <secret>`.
4. Create a RevenueCat entitlement named `premium`, attach every qualifying product, and create an offering with monthly, annual, and lifetime packages. Add the public iOS and Android SDK keys to `mobile/.env`.
5. In App Store Connect and Play Console, create the matching in-app products. Monthly and annual are auto-renewing subscriptions; lifetime is a non-consumable purchase. Set local storefront prices, tax details, and store descriptions there. Test purchase, renewal, cancel, refund, restore, expiration, and account deletion with store sandbox accounts.
6. Replace the `com.slidepilot.app` bundle/package IDs before the first store build if you do not own them. These IDs become difficult to change after publication. Set signing credentials, app icons, screenshots, age rating, support URL, privacy URL, and review contact in the store consoles. Build with a native development/production build; RevenueCat purchases do not work in Expo Go.

## 2. Pricing decision required

Desired monthly prices by renewal number are **$5, $4.50, $4, $3.50, $3, $2.50, then $2**; annual is **$19.90** and lifetime is **$29.90** in USD. Each store controls the actual local price tier, tax, and recurring terms. The sequential six-step monthly decline is **not implemented** by the current single monthly store product. The monthly package must not be published with a claim that each renewal drops unless a tested store-compliant offer system and renewal transition is added. A fixed-price monthly product, annual product, and lifetime product can be configured now. The checkout always displays the store's actual price.

## 3. Desktop behavior

Run `npm run desktop` after installing root dependencies. `npm run desktop:build` creates platform installers; signing and notarization credentials are still needed for public distribution. The red dot and touchpad move a pointer **inside the presentation window**. The touchpad does not move the operating system cursor. System volume works on macOS through `osascript`. Notification muting on macOS calls user-created Shortcuts named by `SLIDEPILOT_FOCUS_ON_SHORTCUT` and `SLIDEPILOT_FOCUS_OFF_SHORTCUT`. The desktop viewer reports an error if these are absent. Windows and Linux system controls are not implemented. Do not advertise them for those platforms yet.

The desktop server binds to the local network on port 3000. Pair only on trusted Wi-Fi. The six-character pairing code and publicly served uploaded PDF are unsuitable for an internet-exposed server. Package and sign the Electron app for each target desktop OS before distributing it.

## 4. Store and legal material

Publish a real HTTPS privacy-policy URL and terms URL based on [`PRIVACY_POLICY.md`](PRIVACY_POLICY.md) and [`TERMS.md`](TERMS.md), replacing legal entity, contact, date, retention, and regional details. Have them reviewed for the markets where you sell. The app permits account deletion; deleting an account does not cancel the store subscription. Complete App Store privacy labels and Play Data Safety from the final service configuration. Provide a review demo account and instructions for pairing with the desktop app.

Relevant current rules: [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/9858738), [Google Play subscription policy](https://support.google.com/googleplay/android-developer/answer/9900533), [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks), and [Supabase React Native Auth](https://supabase.com/docs/guides/auth/quickstarts/react-native). Store review is performed by Apple and Google; code and documents alone cannot guarantee acceptance.

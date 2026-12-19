# MEDPATH Mobile — MVP starter

A dark, bold, gamified Expo + React Native starter for an iOS/Android pre-med application companion.

## Run locally
1. Install Node.js LTS.
2. In this folder run `npm install`.
3. Run `npx expo start`.
4. Install Expo Go on your phone and scan the QR code, or use an iOS/Android simulator.

## Included in this first prototype
- Mobile dashboard and tab navigation
- Guided healthcare experience reflection prompts
- Personal statement editor with the 5,300-character AMCAS counter
- Work & Activities draft editor with 700-character counter and Most Meaningful 1,325-character field
- Readiness progress visualization and quest checklist
- Hip-Hop music preference placeholder

## Important MVP boundaries
- Drafts are currently held in local component state and are not persisted.
- AI feedback and letter-grade evaluation are placeholders; no automated grade is generated yet.
- Readiness score is a prototype activity-completion indicator, not an admissions prediction.
- Apple Music playback is not connected. Production playback requires MusicKit authorization, subscription/account handling, and platform-specific implementation.
- Do not enter protected health information or identifying patient details.

## Next engineering milestones
1. Add secure authentication and encrypted/policy-compliant cloud persistence.
2. Add server-side AI evaluation with transparent rubrics, structured feedback, and safeguards against fabricated experiences.
3. Add profile-based readiness dimensions and explainable scoring; avoid acceptance-probability claims.
4. Integrate Apple Music via MusicKit where supported and permitted.
5. Add tests, accessibility review, privacy disclosures, and App Store / Play Store release configuration.

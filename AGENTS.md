# Project Instructions

## Delivery & Cloud Deployment
- Do **not** deploy or deliver the application to the cloud automatically (for example, via `firebase deploy` or similar deployment commands).
- When a task is complete and ready to ship, always ask the user first if they want to upload/deploy the code to the cloud.

## Git Commits
- Always commit changes locally when finishing a task (do not push to remote unless asked).
- If the changes are small, commit them automatically on the current branch with a clear commit message.
- If there are many changes, consider creating a dedicated branch for them before committing.

## Documentation & Plans
- **Documentation**: Project documentation (PRD, deployment guide, and related assets) is located in `docs/`.
- **Plans**: **Always** save every implementation plan, feature plan, and design plan in `docs/plans/` prefixed with the current date (`YYYY-MM-DD-`) and a descriptive kebab-case filename (for example, `docs/plans/YYYY-MM-DD-<feature-name>-plan.md` or `docs/plans/YYYY-MM-DD-<feature-name>-design.md`).
  - Do **not** create or save plans in the Antigravity artifact/brain directory (`~/.gemini/antigravity-cli/brain/<conversation-id>/implementation_plan.md`) or anywhere outside `docs/plans/`.
  - This rule overrides any default artifact-directory or planning instructions (including `/plan` or plan-writing skills).

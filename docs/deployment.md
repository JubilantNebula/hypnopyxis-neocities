# Neocities deployment with GitHub Secrets and Cloudflare R2

Public PR checks use examples and original placeholders. The optional `Neocities` job runs after those checks on `main`, reconstructs configuration from Secrets, downloads authorized images from private R2 storage and builds in a new temporary directory. It never moves or overwrites the workstation's local files or `_site/`. No private GitHub artifacts or caches are created; the npm cache contains dependencies only.

The repository's existing **Public build** workflow contains both jobs. The owner has enabled automatic publication after successful checks on `main`, including each merged PR. Production changes publish after merge; PR checks do not receive deployment credentials.

## 1. Upload images to a private R2 bucket

In Cloudflare, open **R2 Object Storage**, create or select a bucket using **Standard** storage, and leave public access disabled. Neither `r2.dev`, a public domain nor CORS is needed: only the runner downloads the originals. Neocities serves the published images.

Upload only resources authorized for publication. With the example asset paths, the bucket's object keys are:

```text
characters/left-default.gif
characters/left-active.gif
characters/right-default.gif
characters/right-active.gif
characters/left-default.png
characters/left-active.png
characters/right-default.png
characters/right-active.png
images/avatar.png
```

Create `characters` and `images` folders in the dashboard and upload their files inside them, or upload a directory preserving this structure. Check the final object names: do not add `src/assets/local/` or an extra enclosing folder. Do not upload MP3, environment files, references or JSON configuration to this bucket for this workflow.

PNG static alternatives are optional; an HTTP 404 for a static alternative uses the original public placeholder. Animated/default character resources configured under `default` and `active`, and the avatar when enabled, are required: missing objects stop the deploy. To omit the avatar, use `"avatarEnabled": false` in the profile JSON. Custom image paths must match `HYPNO_ASSETS_JSON` and pass the existing asset validator. Only configured resources are downloaded; the workflow never lists the bucket.

If you prefer a bucket folder such as `production/`, put all the above keys below it and set `R2_PREFIX=production`. The asset JSON paths remain `assets/local/characters/...`; only the R2 lookup receives this prefix. Object names are case-sensitive. The original file bytes and proportions are preserved.

Create an R2 API token with **Object Read only**, restricted to this bucket. Record the **Access Key ID** and **Secret Access Key**. These S3 credentials differ from a general Cloudflare API token. Copy the bucket's **S3 API endpoint**: typically `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, without a trailing bucket name. Jurisdiction-specific `.eu`, `.us` and `.fedramp` endpoints are also supported. See [Cloudflare authentication](https://developers.cloudflare.com/r2/api/tokens/).

## 2. Add GitHub Secrets

Open the repository's **Settings → Environments → New environment**, name it exactly `neocities`, and restrict deployment branches to `main`. For an existing environment, review its current settings. Leave **Required reviewers** and wait timers disabled so each successful merge deploys without a second approval. Environment protection rules are configured in GitHub settings, not in the workflow file. See [managing deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments). Add the following **environment secrets**:

| Secret name | Value |
| --- | --- |
| `HYPNO_PROFILE_JSON` | Entire contents of `config/profile.local.json` |
| `HYPNO_SITE_JSON` | Entire contents of `config/site.local.json` |
| `HYPNO_THEME_JSON` | Entire contents of `config/theme.local.json` |
| `HYPNO_EFFECTS_JSON` | Entire contents of `config/effects.local.json`, with `"soundAvailable": false` |
| `HYPNO_ASSETS_JSON` | Entire contents of `config/assets.local.json` |
| `R2_ACCESS_KEY_ID` | R2 read-only Access Key ID |
| `R2_SECRET_ACCESS_KEY` | R2 read-only Secret Access Key |
| `NEOCITIES_API_KEY` | API key from Neocities settings for the intended destination site |

Paste the raw JSON object, including `{` and `}`, into the Secret value. Do not paste the filename, wrap the object in quotes, encode it in base64 or escape its newlines. Each JSON Secret is required; use `{}` deliberately if you want to inherit all example values for that configuration. Objects merge recursively; arrays and scalar values replace their example values. GitHub Secrets are limited to 48 KB each. The JSON's profile text and frontend settings become public when compiled; never put operational credentials inside them. See [GitHub Secret limits](https://docs.github.com/en/actions/reference/security/secrets).

For Neocities free, add `"soundAvailable": false` to the effects JSON before saving the Secret. This hides entry/profile sound controls, volume, the missing-audio message and the blocked-playback button. Audio is neither downloaded nor copied to the output, even with an old enabled browser preference. Regular local builds can restore sound by setting this flag to `true` on compatible hosting; playback still requires opt-in. The Neocities deploy rejects `true`.

Optional upload from PowerShell using an already-authenticated GitHub CLI, from this repository:

```powershell
gh api --method PUT repos/{owner}/{repo}/environments/neocities
Get-Content -Raw config/profile.local.json | gh secret set HYPNO_PROFILE_JSON --env neocities
Get-Content -Raw config/site.local.json | gh secret set HYPNO_SITE_JSON --env neocities
Get-Content -Raw config/theme.local.json | gh secret set HYPNO_THEME_JSON --env neocities
Get-Content -Raw config/effects.local.json | gh secret set HYPNO_EFFECTS_JSON --env neocities
Get-Content -Raw config/assets.local.json | gh secret set HYPNO_ASSETS_JSON --env neocities
```

These commands read your files without changing them. Update the effects Secret with the required flag using the dashboard if the local file does not contain it. Prefer the dashboard for credentials so they are not entered into shell command history. Never commit the original JSON or credentials.

## 3. Add repository variables

Open **Settings → Secrets and variables → Actions → Variables** and create:

| Variable | Value |
| --- | --- |
| `R2_ENDPOINT` | S3 API endpoint copied from Cloudflare, without the bucket name |
| `R2_BUCKET` | Exact bucket name |
| `R2_PREFIX` | Optional folder prefix, such as `production`; omit for bucket-root objects |

R2's account endpoint and bucket name are operational settings, not credentials. Keep the access keys in Secrets. No secrets are needed for public CI. Standard GitHub-hosted runners are free for public repositories; Cloudflare's free allowance has storage/request limits and excess usage can be billed. See [Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## 4. Protect main and test before publishing

1. Configure the Secrets, R2 settings and `neocities` environment before merging the workflow: successful pushes to `main` automatically publish. The manual trigger becomes available after the workflow exists on the default branch. To validate setup before the first production merge, temporarily disable the workflow in GitHub Actions, merge it, then re-enable it and run the dry run manually before merging further changes.
2. In **Settings → Rules → Rulesets**, protect `main`: require a PR and the successful **build** status check, and disable bypass/direct pushes. For a sole maintainer, leave required PR approvals at zero: reviewing and merging the PR is the owner's publication decision. GitHub does not allow authors to approve their own PRs; require another review only if a second maintainer joins. See [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
3. Open **Actions → Public build → Run workflow**, select `main`, leave **dry_run** checked and run it. The public job must pass; the Neocities job must report `Dry run passed`. It validates JSON, authenticates to R2, downloads configured resources and compiles/validates the actual personalized site. It does not contact Neocities or require its API key for this test. Logs contain counts and generic error messages, not configuration or images.
4. For an end-to-end publication test, set `NEOCITIES_API_KEY` to a separate test site's API key, run again with **dry_run** unchecked, then inspect that test site. The key determines the destination; the script has no site-name override. If you use the production key, this step updates production.
5. At 1440, 768 and 375 px, inspect the warning, introduction and profile. Confirm the correct text/images, absent sound controls, visible keyboard focus, working anchors and no covered controls. Test reduced motion, disabled animation, reload of an accepted session and static reading with JavaScript disabled. For a saved browser preference with sound enabled, confirm no audio requests occur.
6. Restore the intended production API key. Merge a small reviewed PR; checks must pass before Neocities receives the changed files, with no separate deployment approval. An unmerged PR and a failed check must never publish.
7. Rerun an unchanged successful publication: it should report `already up to date`. To test rollback, revert the code via a new PR and merge it; do not rerun an old commit. Restore the previous Secrets/R2 files separately if those inputs changed.

Public tests use synthetic data and mocked R2/Neocities responses, including a real isolated Eleventy build. They do not access your cloud accounts. The manual dry run is the check of your real credentials, object names and configuration.

## Optional Django archive and ongoing updates

The static profile and the Django archive have separate releases. This repository's workflow deploys only Neocities. Django installation and updates remain manual in the sibling `HypnoPyxis-PythonAnywhere` project; follow its `docs/pythonanywhere.md` for the full initial setup, WSGI and backup procedures. PythonAnywhere uses a Web application and WSGI rather than Django's development server; see the [hosting guide](https://help.pythonanywhere.com/pages/DeployExistingDjangoProject/).

For the first integrated release:

1. Deploy Django first. On PythonAnywhere, keep its own stable `DJANGO_SECRET_KEY` in the server `.env`, set `DJANGO_DEBUG=false`, the exact production host in `DJANGO_ALLOWED_HOSTS`, HTTPS archive URLs in `PUBLIC_BASE_URL` and `DJANGO_CSRF_TRUSTED_ORIGINS`, and `DJANGO_SECURE_SSL_REDIRECT=true`. Set `API_ALLOWED_ORIGINS=https://hypnopyxis.neocities.org` so the static site's browser requests can read the public API. These values belong to Django, not GitHub's Neocities environment.
2. Apply migrations, collect static files and run `python manage.py check --deploy --fail-level WARNING` using the server virtualenv, then reload the Web application. Map `/static/` as documented by that project. Leave `/media/` unmapped: Django authorizes avatar access. A fresh database has no local users or demo data; importing existing records is a separate private backup operation.
3. Verify the archive login at `/entrar/` and the JSON endpoint at `/api/v1/public/`. The public API requires no frontend token. Authorized avatars are served from the archive, so comments, counters and member avatars need no additional R2 objects or GitHub Secrets.
4. Review the existing `HYPNO_SITE_JSON` Secret in the `neocities` environment. Its top-level `community` object controls this integration. Merge the following example into the existing JSON, preserving other settings and using the actual HTTPS archive origin without a path:

   ```json
   {
     "community": {
       "enabled": true,
       "baseUrl": "https://archive.example.com",
       "localBaseUrl": "http://localhost:8000"
     }
   }
   ```

   Only change `baseUrl` if the current configured production origin differs. Keep `localBaseUrl` for development. New labels and settings, including the metrics/comments navigation labels, inherit example defaults when absent from the Secret. Existing overrides remain in effect. Do not add derived metrics/comments entries to `site.sections`; the site inserts these categories automatically. Set `community.enabled=false` to omit the integration.
5. Merge the reviewed static changes into `main`, run **Public build** manually with **dry_run** checked, then publish with it unchecked when ready. A dry run validates the build and R2 inputs; it does not test the live Django API or browser CORS. From Neocities, scroll to both archive sections and test metrics, comments, pagination, retry, anonymous profiles and the **Mi espacio** link at 1440, 768 and 375 px. If the host has a Content Security Policy, it must allow the archive origin in connections and images.

For subsequent changes:

| Change | Required action |
| --- | --- |
| Static templates, JavaScript, CSS or example configuration | Review and merge a PR; publish Neocities after checks pass |
| Personal text, theme, effects or integration URL/copy | Update the corresponding existing JSON Secret and manually run the Neocities workflow; changing a Secret alone does not rebuild |
| Character or profile images used by the static build | Update the configured R2 objects and asset JSON Secret if paths changed, then manually run the Neocities workflow |
| Django code or dependencies | Back up server data, upload the sibling project's source bundle, activate its virtualenv, run `bash deploy/update.sh`, reload Web and check login/API |
| Django production environment | Update the server `.env`, run the production checks and reload Web; an archive-origin change also requires updating `HYPNO_SITE_JSON` and rebuilding Neocities |
| People, histories, consent, comments or member avatars | Manage them in Django; the widget fetches current API data when loaded, without a static rebuild |

Do not replace the server database, `.env` or uploaded avatars with development files during an update. Keep database/media backups separately from the public source repository and the static site's R2 assets.

## Runtime behavior and recovery

`npm run deploy:check` and `npm run deploy` read the environment names above, not `.env` automatically. The first downloads/builds without publishing; the second publishes. Both use a temporary workspace removed on success or failure and leave your local `_site/` intact. The deployment job does not use `build:public` for its personalized output.

Deployment jobs are serialized with a queue of up to 100 pending jobs. Commits superseded on `main` before their job starts are skipped so an older workflow cannot overwrite a newer merged site. Thus rapid merges can be combined into publication of the latest version. The pipeline uses the configuration and R2 object contents available at execution time; Secrets/R2 updates alone do not trigger a workflow. Run it manually after changing those inputs.

The uploader compares local SHA-1 hashes with Neocities, waits until ten minutes after the most recent remote file update when needed, sends only changed files in one multipart request, then verifies remote hashes. An unchanged build does not upload. It never deletes unrelated or obsolete remote files. Old audio or removed images already hosted on Neocities remain there until removed manually. A failed upload or verification fails the workflow; rerunning repairs remaining differences. Neocities uploads are not a transactional deployment, so an interrupted request can leave a partial update. See the [Neocities API](https://neocities.org/api).

Missing/malformed Secrets, invalid configuration, incorrect R2 permissions, missing required objects, audio enabled on free hosting, unexpected output files or detected credentials stop publication. Optional absent static images use original placeholders; forbidden or failed requests are not silently ignored. If a job is canceled before cleanup, the GitHub-hosted runner is discarded; private build data is never uploaded as an artifact. Do not run this job on a shared persistent runner.

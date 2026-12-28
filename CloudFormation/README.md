# Cloud-hosted KonOpas metadata generator

Welcome!

This project is intended to provide a cloud-based solution for generating KonOpas metadata from a Google Sheet and committing those artifacts to your GitHub repository.


## Pre-requisites

You need to have an AWS account.  If you need to create an AWS account, see here:
- https://aws.amazon.com/premiumsupport/knowledge-center/create-and-activate-aws-account/

You need to have `aws` installed.  See here:
- https://docs.aws.amazon.com/cli/latest/userguide/install-cliv1.html

You need to have `sam` installed.  See here:
- https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/serverless-sam-cli-install.html

Use a recent SAM CLI and Node.js 24 with npm for local builds. Both Lambda functions run on `nodejs24.x` and package their AWS SDK v3 DynamoDB dependencies from `konopas-publish/src`.

You need to have an S3 bucket for this project.  You only need to create it once, ever.  To create the bucket:
- `aws s3 mb s3://YOUR_BUCKET_NAME --region YOUR_REGION`  # Example regions: us-east-1, ap-east-1, eu-central-1, sa-east-1

Set the `S3_BUCKET` environment variable to _YOUR_BUCKET_NAME_ for future commands.


# Assumptions

- This project assumes that you're running in Windows.  If that's not the case, you'll need to edit the package.json `pack` and
`view-bucket` scripts to specify the `S3_BUCKET` environment variable differently, or you'll need to run the steps by-hand at the
command line.


## Deploying (and un-deploying) the KonOpas metadata generator

From the repository root in PowerShell, install both sets of dependencies and build. The first install provides the registration uploader's AWS signing dependencies; the second installs the pinned publisher tools.

```powershell
Set-Location .\CloudFormation
npm ci
npm ci --prefix .\konopas-publish\src
Set-Location .\konopas-publish
sam build --template-file .\template.yaml
```

In Google Cloud, enable the Drive, Sheets, and Picker APIs, configure the OAuth consent screen, and create a **Web application** OAuth client. Its authorized redirect URI must exactly match `GooglePublishUrl`, which is the stack's `KonOpasBaseUrl` followed by `publish`. The optional Desktop OAuth client for the local CLI is separate.

### Staging

From `CloudFormation\konopas-publish`, deploy the built template to a separate stack and use a unique table name, even if staging is in the same AWS account and Region as production:

```powershell
sam deploy --guided --template-file .\.aws-sam\build\template.yaml --stack-name konopas-staging --region us-east-1 --capabilities CAPABILITY_IAM
```

Set `ConfigTableName` to `ConfigTable-staging` (or another unused name). Supply `GoogleClientId`, `GoogleClientSecret`, `GooglePublishUrl`, and `PublishSessionKey` when prompted, or use your protected deployment mechanism. The session key must be a base64-encoded random 32-byte value. Decline the prompt to save guided arguments when entering secrets. Don't commit credentials. API Gateway logs must not include cookies, full callback query strings, or request bodies.

If SAM prompts about routes without an API Gateway authorizer, `/publish` intentionally handles Google sign-in and authorization in the Lambda. `POST /configuration` uses AWS IAM.

For the first staging deployment, use a placeholder HTTPS `GooglePublishUrl` and don't use the publisher yet. After deployment, get the actual base URL:

```powershell
aws cloudformation describe-stacks --stack-name konopas-staging --region us-east-1 --query "Stacks[0].Outputs[?OutputKey=='KonOpasBaseUrl'].OutputValue" --output text
```

Append `publish`, register that exact URL with Google, and rerun the staging deploy command with the updated `GooglePublishUrl` and the same table name. Then run the [staging smoke test](#staging-smoke-test).

### Production

After staging passes, build the production revision using the same build steps. From `CloudFormation\konopas-publish`, deploy to the existing production stack:

```powershell
sam deploy --guided --template-file .\.aws-sam\build\template.yaml --stack-name konopas-deploy --region us-east-1 --capabilities CAPABILITY_IAM
```

Keep `ConfigTableName` at its default `ConfigTable` to preserve existing registrations. Supply the production OAuth parameters, session key, and existing publish URL. Keep the existing API ID and stage so checked-in `publish.html` links continue to work.

If you ever want to remove the production deployment, run from `CloudFormation\`:
- `npm run delete-stack`

After removing the deployment, you can also choose to clean up the S3 bucket:
- `aws s3 ls s3://YOUR_BUCKET_NAME`
- Per ID output from above command: `aws s3 rm s3://YOUR_BUCKET_NAME/ID_FROM_VIEW_BUCKET`


## Getting the URL of the KonOpas metadata generator

To get the production URL, run from `CloudFormation\` (for staging, use the command in [Staging](#staging)):
- `npm run view-stack`
- Note the URL listed in the output.  This is the _KonOpas-Base-URL_.  This URL will be needed in later steps.


## Writing the configuration

The KonOpas metadata generator must be configured for your project before it can generate metadata for your project.

1. Create a GitHub personal access token with the minimum permissions needed to commit code to your project's GitHub repository:
   
   https://help.github.com/en/github/authenticating-to-github/creating-a-personal-access-token-for-the-command-line

   Be sure to record the token ID after generating it; you will not be able to retrieve it later, nor will this toolchain will not reveal it to you later.

2. Commit the year's `util2/config.json` to the branch the publisher will update. See the [new-year checklist](../README.md#create-guide-for-new-year). The file must list one `program` tab and one `people` tab, both with output path `../data`. The sheets can be private.

3. Create a private registration JSON file with the following structure. Do not commit it; it contains the GitHub token.
   ```
   {
     "github": {
       "token": "GITHUB PERSONAL TOKEN FROM STEP #1",
       "username": "GITHUB LOGIN ID ASSOCIATED WITH THE TOKEN",
       "reponame": "GITHUB REPOSITORY NAME"
     },
     "repository": {
       "branch": "heads/master",
       "subdir": "SUBFOLDER FOR KONOPAS METADATA, e.g. 2019"
     },
     "publishAccess": "editors"
   }
   ```
  
4. Send the configuration

   From `CloudFormation\`, run `node .\index.js "HTTPS-REGISTRATION-URL" "PATH-TO-CONFIG.json"`. Use the target stack's `KonOpasBaseUrl` followed by `configuration` (for example, `https://API_ID.execute-api.us-east-1.amazonaws.com/Prod/configuration`).

   The uploader signs requests with your AWS profile or environment credentials. The operator needs `execute-api:Invoke` for `POST /configuration` on the target stage. A failed upload reports the error and exits nonzero.

The publisher runs the same pinned KonOpas generator as the local utilities and reads the spreadsheet settings from the commit it publishes against. Existing registrations default to `editors`; use `readers` to also allow signed-in viewers and commenters. The Lambda checks the signed-in user's effective access to every configured spreadsheet each time. Any legacy `gdrive` fields in DynamoDB are ignored. Update the year config in Git to change spreadsheet settings; there is no need to re-register the year.


## Staging smoke test

Use the staged HTTPS `/publish?convention=NAME&year=YYYY` URL. The `convention` and `year` must match the `reponame` and `subdir` in the registration. A `GET` opens the sign-in page and never publishes. Select **Sign in and grant spreadsheet access** on first use; Picker shows only configured spreadsheets. Once granted, use **Sign in with existing access**, then explicitly click **Publish guide**. A successful changed publish creates one `Scripted publish.` commit. An unchanged publish creates none.

The publish result reports room overlaps and participant double-bookings, even if no commit was needed. Room overlaps include the same guidance as the pocket-schedule CLI; conflicts do not block publishing.

On every publish, Lambda renders `pocketSchedule.html` from the same program data. It uses the `locations` and `exclude` settings from the year's `util2/pocketSchedule.json` at the target commit if present, or the default room settings otherwise. A missing or changed pocket schedule is included in the same commit as the guide data and refreshes the app-cache timestamp, even when the guide data itself is unchanged. If all outputs already match, no commit is created. The publisher conflict report still checks all rooms, including those excluded from the pocket schedule.

Verify that an editor can publish in both modes, a viewer only in `readers`, and an unshared or revoked user in neither. Verify that a request with no authenticated session cannot publish and that an unsigned request cannot register a year. Test against a disposable GitHub repository, not the live guide.


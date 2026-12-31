# IBM Bob with AWS Bedrock, Google Vertex AI and watsonx.ai

What is set up in this repository, and which keys you need. Facts were checked against the vendors' documentation on 31 December 2026.

| File | What it does | Bob online (SaaS) | Bob self-hosted |
|---|---|---|---|
| `.github/workflows/bob-ci.yml` | Bob reviews each pull request to `main` and leaves one comment | Yes | Needs extra work, see [Limits](#limits) |
| `.bob/mcp.json` | Lets Bob in your editor work with GitHub | Yes | Yes |
| `deploy/ibm-bob/model-config.yaml` | Chooses the cloud and model behind Bob | **Not used** | Yes |

With online Bob, IBM runs the models. IBM documents your own Bedrock, Vertex AI or watsonx.ai account only for [self-hosted Bob](https://bob.ibm.com/docs/ide/enterprise/on-premises/model-gateway/configuration), which runs on Red Hat OpenShift and is sold through IBM.

## Set up online Bob

1. **Create the Bob key.** Sign in at [bob.ibm.com](https://bob.ibm.com), open API keys and create one of type **Inference**. IBM shows it once.
2. **Give it to GitHub.** Open [Actions secrets](https://github.com/RivicQ/RivicQ_CSPM_EaaS/settings/secrets/actions), choose **New repository secret**, name it `BOB_API_KEY` and paste the key. The workflow accepts IBM's license for you when it runs, so read it first with `bob --show-license`.
3. **Protect `main`.** In [Rules](https://github.com/RivicQ/RivicQ_CSPM_EaaS/settings/rules), add a branch ruleset for `main` that requires a pull request and blocks force pushes. Without it, any token that can write to the repository can push to `main`, including Bob's.
4. **Connect your editor to GitHub.** Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) as described in the checklist. Set it as `GITHUB_PERSONAL_ACCESS_TOKEN` in the environment that starts Bob, then open this repository in Bob.
5. **Try it.** Open a small pull request. The first runs show whether the cost limit suits you.

Until step 2 is done, the workflow passes and says that Bob did not review.

## Secrets checklist

Add only what you use. Never put a value in a tracked file, an issue or a chat.

### GitHub repository secrets and variables

| Name | Kind | Needed | Least privilege |
|---|---|---|---|
| `BOB_API_KEY` | Secret | Yes, for reviews | Type **Inference**: tied to one instance and team, and usable only for model requests |
| `BOB_MAX_COST` | Variable | Optional | Most a single review may spend, in Bobcoins. Default 2 |

`GITHUB_TOKEN` is made by GitHub for each run. Do not create it. **Do not add AWS, Google Cloud or IBM Cloud keys to GitHub:** nothing in this workflow uses them, so they would only be a risk.

### Your computer

| Name | Needed | Least privilege |
|---|---|---|
| `GITHUB_PERSONAL_ACCESS_TOKEN` | For `.bob/mcp.json` | Fine-grained token, **only this repository**, 90 days or less. Contents, Issues and Pull requests: read and write. Metadata: read. Nothing else, and in particular no Administration, Secrets or Workflows |

Bob reads this from its own environment. It does not load the repository's `.env` file by itself.

### Self-hosted Bob only

Copy `deploy/ibm-bob/secrets.env.example` to `deploy/ibm-bob/.env`, which git ignores.

| Cloud | Variables | Least privilege |
|---|---|---|
| AWS Bedrock (default) | `BOB_SECRET_AWS_ACCESS_KEY`, `BOB_SECRET_AWS_SECRET_ACCESS_KEY` | A separate IAM user with only [`aws-bedrock-policy.json`](../deploy/ibm-bob/aws-bedrock-policy.json), no console access. Replace `YOUR_AWS_ACCOUNT_ID` first. It can call one model, through the EU profile |
| Google Vertex AI | `BOB_SECRET_GEMINI_CREDENTIALS` | A separate service account with only **Vertex AI User** (`roles/aiplatform.user`) on one project. The value is its JSON key in base64. Put the project ID in `model-config.yaml` |
| IBM watsonx.ai (experimental) | `BOB_SECRET_WATSONX_API_KEY` | A service ID with access to only the watsonx.ai Runtime instance it needs, not your personal IBM Cloud key |

Bob's gateway takes no watsonx.ai project ID, so there is no variable for one.

### Keep them safe

- Replace keys every 90 days, and at once when someone leaves or a key appears where it should not.
- Set a budget alert in AWS, Google Cloud and IBM Cloud.
- Keep GitHub [secret scanning and push protection](https://github.com/RivicQ/RivicQ_CSPM_EaaS/settings/security_analysis) on.
- `.gitignore` covers the usual credential file names. It cannot stop a key pasted into a normal file.

## Choose the cloud (self-hosted)

IBM says to configure one core model at a time. In `model-config.yaml`, change the line marked `SWITCH` to `*vertex_gemini` or `*watsonx_granite`, then:

```bash
cd deploy/ibm-bob
bobctl update-model-config --model-config model-config.yaml --update-secrets --dry-run
bobctl update-model-config --model-config model-config.yaml --update-secrets --cleanup
```

`--cleanup` deletes the rendered files, one of which holds the real keys.

## What Bob may do

- **In pull requests:** read the change and the code on `main`, nothing else. Files named in `.bobignore`, such as key files, are left out of the change it gets. A key pasted into a normal file is not. It cannot edit, run commands or push. A second job without Bob posts the comment.
- **In your editor:** read, create branches, commit to branches, and open or edit issues and pull requests. Bob asks before each write. The merge and delete tools are not offered. Only the ruleset in step 3 actually stops a push to `main`.
- **Pull requests from forks and Dependabot:** not reviewed, because GitHub does not give them secrets.

## Limits

- The review itself has not run yet: it needs your `BOB_API_KEY`.
- `model-config.yaml` follows IBM's documented format but has not been applied to a gateway.
- One pull request cannot be reviewed by all three clouds. Online Bob does not offer the choice, and the self-hosted gateway takes one core model at a time.
- watsonx.ai is experimental. IBM's gateway page has no watsonx.ai section and does not list Granite. Confirm the points noted in `model-config.yaml` with IBM first.
- For reviews through self-hosted Bob, the runner must reach your cluster. Ask IBM how to point Bob Shell at it; the public documentation we checked does not say.
- The settings check catches mistakes, not a person who also edits the checker. Look closely at changes to `.bob`, `.bobignore`, `.github` and `scripts/bob_ci.py`.
- Bob can miss problems and report false ones. Do not make its review a required check, and keep a human reviewer.
- We use GitHub's own MCP server because `@modelcontextprotocol/server-github` is archived and unmaintained.

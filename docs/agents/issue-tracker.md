# Issue tracker: GitHub (milestones + Project)

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

Work is organised **flat**: issues are never nested. Two structures sit alongside the issues:

- **Milestones are epics.** One milestone per epic or feature. The spec issue and every ticket for that epic are assigned to the same milestone.
- **The GitHub Project "RUM Monitoring"** (user-owned, `--owner @me`, project number `1`, linked to this repo) is the board. Every issue is added to it. Its `Status` field tracks workflow (Backlog / Ready / In progress / In review / Done), and it can be grouped or filtered by milestone.

**Never use sub-issues** (`--parent`, `--add-sub-issue`, the `sub_issues` API). When a skill would make an issue a child of a parent, assign it to the parent's milestone instead and put `Spec: #<spec>` at the top of the body.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone. Project commands need the `project` token scope; if one fails on scope, ask the user to run `gh auth refresh -s project`.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..." --milestone "<epic>" --project "RUM Monitoring"`. Use a heredoc for multi-line bodies. Omit `--milestone` only for work that belongs to no epic.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments,milestone`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments,milestone --jq '[.[] | {number, title, body, milestone: .milestone.title, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label`, `--milestone` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Move an issue to an epic**: `gh issue edit <number> --milestone "<epic>"` (`--remove-milestone` to clear).
- **Close**: `gh issue close <number> --comment "..."`

## Epics (milestones)

- **List epics**: `gh api 'repos/{owner}/{repo}/milestones?state=open' --jq '.[] | {number, title, description, open_issues, closed_issues}'`
- **Create an epic**: `gh api --method POST repos/{owner}/{repo}/milestones -f title="<epic>" -f description="<one-paragraph goal; link the spec issue>"`
- **Update an epic**: `gh api --method PATCH repos/{owner}/{repo}/milestones/<milestone-number> -f description="..."`
- **Close an epic** (once all its issues are closed): `gh api --method PATCH repos/{owner}/{repo}/milestones/<milestone-number> -f state=closed`
- **A spec** is an ordinary issue in its epic's milestone. Tickets derived from it go in the same milestone, each with `Spec: #<spec>` at the top of the body.

## Project board

- **Project**: number `1`, ID `PVT_kwHOAGbzVc4BtvdW`, https://github.com/users/sanjaytwisk/projects/1
- **Add an existing issue**: `gh project item-add 1 --owner @me --url <issue-url>` (not needed when the issue was created with `--project`).
- **Find an issue's item ID**: `gh project item-list 1 --owner @me --format json --jq '.items[] | select(.content.number == <n>) | .id'`
- **Set a field**: `gh project item-edit --id <item-id> --project-id PVT_kwHOAGbzVc4BtvdW --field-id <field-id> --single-select-option-id <option-id>`, using the IDs below. If an edit fails on an unknown ID, the fields were changed in the UI: refresh with `gh project field-list 1 --owner @me --format json` and update this table.

| Field    | Field ID                         | Options (option ID)                                                                                           |
| -------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Status   | `PVTSSF_lAHOAGbzVc4BtvdWzhr3aMY` | Backlog (`f75ad846`), Ready (`61e4505c`), In progress (`47fc9ee4`), In review (`df73e18b`), Done (`98236657`) |
| Priority | `PVTSSF_lAHOAGbzVc4BtvdWzhr3ank` | P0 (`79628723`), P1 (`0a877460`), P2 (`da944a9c`)                                                             |
| Size     | `PVTSSF_lAHOAGbzVc4BtvdWzhr3ans` | XS (`6c6483d2`), S (`f784b110`), M (`7515a9f1`), L (`817d0097`), XL (`db339eb2`)                              |

- **Status flow**: new issues start in `Backlog`; move to `Ready` when the issue gets `ready-for-agent` or `ready-for-human`; `In progress` on claim; `In review` when a PR is open; `Done` on close.
- The Project has `Parent issue` / `Sub-issues progress` fields by default. Leave them unused: this repo does not nest issues.
- Triage state stays in **labels** (see `triage-labels.md`). The Project's `Status` covers workflow; the only link between them is the `Backlog` → `Ready` move above. Don't add Status values for triage states.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue in the relevant milestone and add it to the Project, as in **Create an issue** above. If the work starts a new epic, create the milestone first.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue; its **child** tickets are flat issues in the same milestone, never sub-issues.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body plus a task list of its children in order (`- [ ] #<n>`). Create it in the effort's milestone (create the milestone first if needed): `gh issue create --label wayfinder:map --milestone "<effort>" --project "RUM Monitoring"`.
- **Child ticket**: an issue in the same milestone, with `Map: #<map>` at the top of the body and labels `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Add it to the map's task list. Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies** (a link, not nesting). Add an edge with `gh api --method POST repos/{owner}/{repo}/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/{owner}/{repo}/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the milestone's open issues except the map (`gh issue list --milestone "<effort>" --state open`), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in the map's task-list order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, tick it in the map's task list, then append a context pointer (gist + link) to the map's Decisions-so-far.

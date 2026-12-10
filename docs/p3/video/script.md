# BuddyUp 视频脚本（一个人录，约 8 分钟）

要求：5–10 分钟。内容包括 PC web、mobile web，host / participant / admin 三种角色，以及 Claude Code 工作流。
台词是英文，照着念或者意思对就行，不用逐字背。【】里是画面操作。

---

## 0. 录制前准备（约 20 分钟，不录）

### 0.1 本地跑起来，用 demo 数据

admin 的演示需要 seed 数据。线上（production）没有 admin 账号，也**不要** seed 线上数据库，所以录制用本地 + Neon 的 `dev` 分支。

```bash
cd ~/Projects/CS6983/buddyup && git switch main && git pull && npm ci
```

确认 `.env` 里有 `DATABASE_URL`（Neon `dev` 分支）、`AUTH_SECRET`、`SEED_PASSWORD`。**不要打开 `.env` 录屏。**
`SEED_PASSWORD` 不要用你在别处用过的密码。

```bash
npm run db:migrate && npm run db:seed && npm run dev
```

- 如果 `db:seed` 拒绝运行，说数据库名不含 dev/preview/local/test，见 `docs/setup.md` 里 `SEED_DATABASE` 的说明。
- 打开 http://localhost:3000 ，能看到 10 个活动就对了。

### 0.2 浏览器

- **窗口 A**（普通窗口）：登录 `maya.chen@northeastern.edu`（host）
- **窗口 B**（无痕窗口，Cmd+Shift+N）：登录 `student@northeastern.edu`（participant）
- **窗口 C**（另一个 Chrome Profile 或者 Safari）：登录 `admin@northeastern.edu`
- 密码都是你的 `SEED_PASSWORD`
- seed 数据里，student（Sam Lee）已经是 "CS 3000 problem set study group" 的成员，所以演示申请加入用 **"Pickup basketball at Marino"**（Maya 发的，student 还没申请）
- 演示中途出错想重来：student 在详情页点 "Leave this activity" 或 "Withdraw request" 就能撤回，再重录这一段。`npm run db:seed` 只恢复 seed 自带的数据，你演示中新建的申请和活动不会被删掉
- 浏览器缩放 110–125%，关掉无关标签页和书签栏里的私人内容，关掉通知（勿扰模式）

### 0.3 提前打开的标签页（Claude Code 部分用）

1. https://github.com/CharlieRK/buddyup （README）
2. `CLAUDE.md` 在 GitHub 上的页面
3. https://github.com/CharlieRK/buddyup/pull/67 （AI review + Sijia 的审核）
4. https://github.com/CharlieRK/buddyup/pull/67/commits （red → green 提交）
5. https://github.com/CharlieRK/buddyup/actions （一次绿色的 CI 运行，点开显示各个 job）
6. https://github.com/CharlieRK/buddyup/pull/36 （Sijia 抓到数据库保护问题的审核）
7. 终端：在仓库目录打开 Claude Code（`claude`），先不要输入
8. https://buddyup-omega.vercel.app （线上版）
9. 博客：https://dev.to/charlierk/two-students-two-claude-code-sessions-one-production-app-building-buddyup-1plk

### 0.4 录屏工具

- Mac 自带：**Cmd+Shift+5** → "录制整个屏幕"，"选项"里选麦克风。
- 或 QuickTime → 文件 → 新建屏幕录制。
- 建议**分段录**（每段一个文件），出错了只重录那一段，最后用 iMovie 拼接。

---

## 1. 开场（0:00–0:30）

【画面：线上首页 https://buddyup-omega.vercel.app】

> Hi, I'm Haoran. This is BuddyUp, built by me and my partner Sijia Chen for CS6983.
> It's a campus-only app where Northeastern students post small activities, like a pickup game,
> a study session or a ramen run, and other students request to join.
> It's live on Vercel, and we built it in about three weeks, each of us working with our own
> Claude Code session. I'll show the app first, then how we built it.

---

## 2. 应用演示：PC web（0:30–3:30）

### 2.1 注册和登录规则（0:30–0:50）

【窗口 B 退出登录，或者开一个新无痕窗口打开 `/signup`，输入 `test@gmail.com`，点注册，显示错误】

> Sign-up is limited to Northeastern emails. Auth is Auth.js with hashed passwords.
> Sijia built this part.

【换成 `/login`，用 `student@northeastern.edu` 登录】

### 2.2 Participant：Explore 和申请加入（0:50–1:50）

【窗口 B：Explore 页，点 Category 里的 "Sports"，再点 "This week"，再点回 "All"】

> This is Explore. You can filter by category and date. Each card shows the open spots as a row
> of seat dots. Blue dots are members, dashed ones are open.

【点 "Pickup basketball at Marino"（Maya 发的，还有空位），进入详情页】

> The detail page shows the host, the members, and one action button for my state.

【点 "Request to join"，写一句 "Can I join? I play most weekends."，点 "Send request"，出现 toast "Request sent"】

> I send a request with a short message. Now I'm waiting for the host.

### 2.3 Host：创建活动和审批（1:50–3:00）

【窗口 A（Maya）：点 "Create activity"，选 Food，标题 "Late night pho run"，选明天的日期，地点 "Pho Basil"，人数点 + 到 5。边填边指一下右边的预览卡】

> As a host, I create an activity. The preview on the right updates as I type, and the form is
> validated with the same Zod schema the API uses.

【点 "Post activity"，跳到详情页，出现 "Activity posted"】

【再点导航栏 "Create activity"，表单是空的】

> A small detail: this form used to keep the last activity's values after posting. That was a real
> bug we found and fixed. I'll come back to it in the Claude Code part.

【点 "My activities" → 找到 "Pickup basketball at Marino" → "Manage requests"，看到 Sam Lee（student）的申请，点 "Approve"】

> On "Manage requests" the host sees each request with the message. I approve it.
> The server checks capacity in a transaction, so a host can't approve past the limit.

【切回窗口 B，刷新详情页，按钮变成 "You're in"】

> And for the participant, the button now says "You're in".

### 2.4 Admin（3:00–3:30）

【窗口 C（admin）：打开 `/admin`，看到两个待处理举报。对一个用户举报点 "Suspend user"，对另一个点 "Dismiss"】

> Students can report an activity or a user. Admins review reports here and can dismiss them,
> remove the activity, or suspend the user. A suspended user is signed out on their next request,
> because we read the account from the database on every request, not from the token.

【可选：窗口 B 打开 `/admin`，显示 403 页面】

> A normal student gets a 403 here.

---

## 3. 应用演示：mobile web（3:30–4:00）

【Chrome 按 Cmd+Option+I 打开开发者工具 → 点 📱（Toggle device toolbar）→ 选 Pixel 7。或者直接用手机打开线上网址，用 QuickTime 录 iPhone 屏幕】

【在手机视图里：Explore 滑动 → 点开一个活动 → 显示 "Request to join" 按钮】

> The same app works on mobile web. It's one responsive Next.js app, tested with Playwright on
> both desktop and a Pixel 7 viewport. A native Expo app was a stretch goal that we didn't get to,
> so mobile here means mobile web.

---

## 4. Claude Code 工作流（4:00–7:30）

### 4.1 规则文件和 CLAUDE.md（4:00–4:45）

【打开 GitHub 上的 `CLAUDE.md`，往下滚到 @imports，再打开 `AGENTS.md` 拉到最底部的 Changelog】

> Everything starts with the rules. CLAUDE.md is short and imports four rule files: AGENTS.md,
> architecture, testing and security. AGENTS.md has a changelog, and every rule in it comes from
> something that went wrong. For example, an early agent stubbed auth with an always-signed-in user,
> so now every route test must check the 401 case.

### 4.2 Skill：/fix-issue 演示（4:45–5:45）

【切到终端里的 Claude Code，输入：`/fix-issue 15`】

> Our workflow is packaged as a skill. /fix-issue reads the issue, the PRD story and the mockup,
> states a plan, then writes failing tests first.

【等 Claude 读完 issue。它应该会因为 `scope:stretch` 标签停下来】

> Here it stops on its own: issue 15 is labelled stretch, and our rules say stretch work only starts
> after the MVP. It follows the rulebook, not just my prompt.

【如果它没停，就说下面这句并按 Esc 中断：】
> In a real run it would continue with the plan and the red tests. Let me show the result on a real PR instead.

【可选，5 秒：输入 `/mcp`，显示 github 和 playwright 两个 MCP 服务器，然后按 Esc】

> We also connect the GitHub and Playwright MCP servers, and Sijia added hooks that block edits to
> .env and run lint and tests automatically.

### 4.3 TDD + AI review + writer/reviewer：#67（5:45–7:00）

【打开 #67 的 Commits 标签页】

> Here's the create-form bug from earlier, PR 67. Every change is test-first: a failing test
> commit, then the fix.

【切到 Conversation 标签，滚到 "Automated AI review (C.L.E.A.R.)" 的评论，高亮 Edge cases 那段】

> Our CI runs an AI review on each PR. Here it found an edge case I hadn't thought of: if the user
> leaves the page before the request finishes, the form stays stale. I turned that into another
> failing test and a fix. That's these last two commits.

【往下滚到 Sijia 的 Approve 审核】

> Then Sijia reviewed it with a fresh session and re-ran the tests at every commit. Every PR in this
> project was reviewed by the other partner.

【打开 #36，滚到 Sijia 的审核评论（数据库保护那段）】

> Reviews caught real problems. On my database PR, Sijia asked what stops the integration tests from
> wiping production. That became a guard that refuses any database not named "test".

### 4.4 CI 和安全关卡（7:00–7:30）

【打开 Actions 里一次绿色的 CI 运行，显示 job 列表】

> Sijia built the pipeline: install, lint, typecheck, tests with a coverage gate (we're at 95 percent),
> build, end-to-end tests, and three security gates: Gitleaks, npm audit and CodeQL.
> Vercel deploys a preview for every PR.

---

## 5. 结尾（7:30–8:00）

【打开 dev.to 博客页面，慢慢往下滚】

> We wrote up what we learned in this blog post. Short version: write the rules first and keep them
> up to date, turn repeated workflows into skills, enforce with hooks and CI instead of prose, and
> review in a fresh session, by a different person.
> Thanks for watching!

---

## 6. 录完之后

1. 用 iMovie 拼接各段（文件 → 新建影片 → 拖入片段），**导出** 1080p。
2. 检查：总长 5–10 分钟；没有露出 `.env`、密码、邮箱收件箱、私人通知。
3. 上传到 YouTube，可见性选 **"不公开（Unlisted）"**；或者传到 Google Drive，共享设为"知道链接的人可以查看"。
4. 在无痕窗口里打开链接，确认别人能看到。
5. 把链接发给我，我把它填进 showcase 草稿，然后你提交 Google 表单。

## 时间表

| 段落 | 内容 | 时长 |
|---|---|---|
| 1 | 开场 | 0:30 |
| 2 | PC web：注册限制、participant、host、admin | 3:00 |
| 3 | mobile web | 0:30 |
| 4 | Claude Code：规则、skill、TDD + AI review + 审核、CI | 3:30 |
| 5 | 结尾 | 0:30 |
| | **合计** | **约 8:00** |

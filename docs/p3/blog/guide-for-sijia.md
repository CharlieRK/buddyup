# 给 Sijia：12/9 前的全部交付物（12/7）

发给：Sijia（@Sijia711）· 来自：Haoran（@CharlieRK）

**截止：12/9（周三）**，你的最后一个工作日。`main` 要求 1 个批准，作者不能批准自己的 PR，12/9 之后
就没人能批了，所以下面的东西都要在那之前合进 `main`。

谢谢你已经批准了 #65 🙏，我这边会合并。

---

## 0. 你要做的 5 件事

| # | 事情 | 在哪里 | 大约时间 |
|---|---|---|---|
| 1 | 审核并批准 **PR #67**（创建表单 bug 修复） | GitHub，见 §1 | 15 分钟 |
| 2 | **博客：写你的 4 个小节** | `docs/p3/blog/draft.md`，见 §2、§3 | 1.5–2 小时 |
| 3 | **Sprint 文档：你的站会和回顾** | `docs/p3/sprints/sprint-1.md`、`sprint-2.md`，见 §4 | 30–45 分钟 |
| 4 | **个人反思**（约 500 词，英文） | 新建 `docs/p3/reflections/sijia.md`，见 §5 | 45 分钟 |
| 5 | 批准第三个 PR（博客、sprint 文档、反思） | GitHub，你推送后我来开 | 10 分钟 |

第 2–4 件都在分支 **`docs/28-sprint-docs`** 上，你有推送权限，直接在这个分支上改：

```bash
git fetch origin && git switch docs/28-sprint-docs && git pull
```

做完推送后在微信说一声。我把这个分支开成 PR，你批准后我合并。

---

## 1. 审核 PR #67：创建表单发布后不会清空（#66）

https://github.com/CharlieRK/buddyup/pull/67 · 2 个文件，主要是测试 · CI 全绿 · AI review 无阻塞问题

**现象：**发布一个活动后，再点导航栏的 "Create activity"，表单里还是上一个活动的内容，"Post activity"
按钮有时还是禁用的，要手动刷新才行。

**原因：**我们开了 `cacheComponents`。在这种模式下，Next.js 16 离开页面时不卸载页面，而是用 React 的
`<Activity>` 把它隐藏起来，所以组件状态全部保留。Next 自带的文档写的就是这种情况：
`node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md` 里的 "Resetting form state on submit"。

**修法**（`src/components/activities/CreateActivityForm.tsx`，约 25 行）：
- 发布成功时做一个标记（`posted` ref）；
- 页面被隐藏时，`useLayoutEffect` 的 cleanup 发现有标记，就把表单字段、错误提示和 `submitting` 恢复成默认值；
- 如果请求返回时用户已经离开了页面，就立刻恢复。这个情况是 AI review 在这个 PR 上指出来的，我补了一个失败测试再修好。

**请重点看：**
1. 在 cleanup 里复位，而不是一收到响应就复位，这样对吗？好处是跳转完成前按钮一直禁用，不会重复发布；没提交就离开的草稿也照样保留，这是 Next 有意提供的体验。
2. 测试的写法：把表单放进 `<Activity mode="hidden">` 再切回 `"visible"`，模拟真实的跳转和返回。这样能不能代表线上的行为？
3. 有没有漏掉的状态。会被复位的是 `values`、`errors`、`formError`、`submitting`。

**TDD 提交顺序**（Commits 标签页）：
- `222cbfa` test → `2a0631d` fix：主要修复，对应 AC1 到 AC4；
- `3358533` test → `0853630` fix：AI review 指出的边界情况。

**手动试**（可选）：
- 打开预览 https://buddyup-git-fix-66-create-form-reset-neu20.vercel.app （如果要求登录 Vercel，就在本地运行：`git switch fix/66-create-form-reset && npm ci && npm run dev`）；
- 发一个活动后再点 "Create activity"，表单应该是空的：分类 Sports、时间 18:00、人数 4，按钮可以点；
- 填一半就离开再回来，填了一半的内容应该还在。

**怎么批准：**Files changed → 右上角 Review changes → Approve，写一两句就行，按 C.L.E.A.R. 格式写更好。
有要改的选 Comment，再在微信告诉我。

---

## 2. 博客怎么分工

博客是**两人合写的一篇文章**，最后发在 dev.to（或 Medium），署两个人的名字。作业要求是
"pair effort, published"，并且要有 "AI workflow insights"。

`docs/p3/blog/draft.md` 已经是**可以发布的版本**，只差你的 4 个小节：

- **你的 4 个小节**：标题已经放好，下面是 `<!-- Sijia: ... -->` 注释，把注释换成你的正文就行，见 §3。顺序已经按文章逻辑排好（`/create-pr` 和 sub-agents → Hooks → CI → Auth.js），不用调整。
- **其他部分**（开头、How we split the work、我写的几节、结尾的 By the numbers 和 5 条经验）已经写完。**请看一遍**，写到你的地方（分工、#36 的审核、协作方式）有不对的直接改，结尾 5 条经验你不同意的也可以改。
- 写完后删掉文件开头那条 `<!-- Publish-ready ... -->` 注释。

**写法要求：**

- 英文，第一人称（"I"），口语化一点，像在讲自己的经历，不要写成文档。
- 每节 **250–350 字**，4 节加起来约 1,200 字。
- 每节最好有**一个具体的例子**：Claude 做错了什么、你怎么发现的、改了什么规则或配置。这是评分里的 "AI workflow insights"，比罗列功能更重要。
- 提到的数字、提交号、PR 号都要是真的，写之前在 GitHub 上核对。
- 不要贴密钥、数据库地址或 `.env` 的内容。

---

## 3. 你的 4 个小节写什么

下面是建议的要点，挑你觉得最有意思的写，不用全写。

### 3.1 Auth.js, profiles and join requests（#37、#38、#41）

- 从自己写 `jose` JWT 换成 Auth.js（Credentials + JWT）。
- `getCurrentUser()` 每次请求都重新查数据库：被封禁的用户立刻失效，角色不从 token 里读。为什么这样设计？
- 只允许 `@northeastern.edu` 注册、bcrypt 加密、登录失败统一提示。
- 申请加入和审批里的容量规则和并发（满员时不能再批）。Claude 有没有在这里犯过错？

### 3.2 Hooks: guardrails Claude can't talk its way past（#56）

- 三个 hook：PreToolUse 拦截 `.env` 和已应用的 migration；PostToolUse 对改过的文件跑 ESLint 和 Prettier；Stop 在改过代码时跑 `npm test`，失败就不让结束。
- 为什么用 hook，而不是在 CLAUDE.md 里写一句"不要改 .env"？（规则是建议，hook 是强制。）
- 一个真实触发的例子，最好有截图（你 #56 里应该有）。
- 我在 #56 审核里提到的 Stop hook 防死循环那一点，可以讲讲你怎么权衡的。

### 3.3 A CI pipeline with eight stages and four security gates（#2、#19、#40、#44）

- 各个阶段：install、lint（ESLint + Prettier）、typecheck、test + 覆盖率 70% 门槛、build、e2e、gitleaks、npm audit、CodeQL，再加 Vercel 预览和生产部署。
- 4 个以上安全关卡：pre-commit Gitleaks、npm audit、CodeQL 和 `security-reviewer`、DoD 里的安全项、OWASP 写进 `docs/security.md` 并导入到 CLAUDE.md。
- AI PR review 的两个 job 设计：带 key 的 job 只有只读 token，发评论的 job 没有 secret。为什么这样拆？
  - 现在它真的在跑了：在 #67 上，它指出了"请求返回前用户就离开页面"这个边界情况，我按它的意见补了测试和修复。可以当作例子用。
- 真实数据库测试的保护（`TEST_DATABASE_URL` 只能指向 `test` 库）。

### 3.4 `/create-pr`, sub-agents and the test-writer（#42、#23）

- `/create-pr` 从 v1 到 v3 改了什么，每次是哪次真实运行暴露的问题（看 `7955013`、`6a410c7` 的提交说明）。我在 #42 审核里指出它写死了 reviewer。
- `security-reviewer`：一个只读的 sub-agent，按 OWASP 审 diff。举一个它抓到的真实问题。
- `test-writer`：只写失败测试，不写实现。你在 T10（管理后台）用它从固定契约生成红色测试（`docs/p3/notes-t10.md`）。

**可以直接粘贴给你的 Claude Code 的提示词：**

```
Read docs/p3/blog/draft.md and docs/p3/blog/guide-for-sijia.md. Help me write the four sections
marked <!-- Sijia --> in draft.md (250–350 words each, first person, English). Use only facts you can
verify in this repository or with gh api: PR numbers, commit SHAs, file names. For each section, find
one concrete example where Claude Code got something wrong and what we changed because of it. Show me
each section before writing it into draft.md, and don't change the other sections.
```

---

## 4. Sprint 文档（`docs/p3/sprints/`）

作业要求每个 sprint 有计划和回顾，**每人每个 sprint 至少 3 次异步站会**。框架和我的部分已经写好，你的部分在
`<!-- Sijia: ... -->` 注释那里：

- **站会**：
  - 你发给我的进度文件（比如那份 14 个问题的交接文件、T10/T11 笔记），可以放进 `docs/p3/sprints/standups/YYYY-MM-DD-sijia-*.md`，在 sprint 文档里链接；
  - 或者直接在 sprint 文档里写几条：日期、做完了什么、接下来做什么、卡在哪里。
  - **不要编**没发生过的站会。Sprint 1 如果只有两三天有进展，就如实写，像我那部分一样注明"根据 git 历史整理"。你 11/24 的提交（`#4` 的 red → green → refactor，以及 HW4 的 CLAUDE.md）可以作为依据。
- **回顾**：Sprint 1（11/28）和 Sprint 2（12/9）各写几条：做得好的、不好的、下次怎么改。

---

## 5. 个人反思（约 500 词）

新建 `docs/p3/reflections/sijia.md`，英文，约 500 词。可以参考我的 `docs/p3/reflections/haoran.md` 的格式。
评分标准要求 "500-word reflections with specific Claude Code insights"，所以重点写 Claude Code 带来的具体体会，比如：

- 哪个功能（hook、skill、sub-agent、MCP）对你帮助最大，举例说明；
- Claude 让你意外的一次（好的或坏的）；
- 结对协作和 writer/reviewer 的体验；
- 如果重来一次，你会怎么用 Claude Code。

这是你个人的反思，写你自己的真实体会就好。

---

## 6. 之后的安排（供你参考）

1. 你推送 §2–§5 后，我把 `docs/28-sprint-docs` 开成 PR，你批准，我合并。
2. 我把博客发布到 dev.to，两个人署名；发布前把链接发给你确认。
3. 我们录 5–10 分钟的视频，然后提交 showcase 表单。

有问题微信找我。谢谢！🙏

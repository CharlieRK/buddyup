# 给 Sijia：博客和 12/9 前的交付物（12/6）

发给：Sijia（@Sijia711）· 来自：Haoran（@CharlieRK）

**截止：12/9（周三）**，你的最后一个工作日。12/9 之后没人能批准 PR，所以下面的东西都要在那之前推到分支上、合进 `main`。

所有内容都在分支 **`docs/28-sprint-docs`** 上，你有推送权限，直接在这个分支上改就行：

```bash
git fetch origin && git switch docs/28-sprint-docs && git pull
```

---

## 1. 你要做的 4 件事

| # | 事情 | 文件 | 大约时间 |
|---|---|---|---|
| 1 | 审 PR #65（memory、skill、MCP 截图证据） | GitHub 上 Approve | 10 分钟 |
| 2 | **博客：写你的 4 个小节** | `docs/p3/blog/draft.md` | 1.5–2 小时 |
| 3 | Sprint 文档：你的站会和回顾 | `docs/p3/sprints/sprint-1.md`、`sprint-2.md` | 30–45 分钟 |
| 4 | 个人反思（500 字，英文） | `docs/p3/reflections/sijia.md`（新建） | 45 分钟 |

做完推送后在微信说一声。我把这个分支开成 PR，你批准后我合并。

---

## 2. 博客怎么分工

博客是**两人合写的一篇文章**，最后发在 dev.to（或 Medium），署两个人的名字。作业要求是 "pair effort, published"，并且要有 "AI workflow insights"。

`docs/p3/blog/draft.md` 已经是**可以发布的版本**，只差你的 4 个小节：

- **你的 4 个小节**：标题已经放好，下面是 `<!-- Sijia: ... -->` 注释，把注释换成你的正文就行，见下面 §3。顺序已经按文章逻辑排好（`/create-pr` 和 sub-agents → Hooks → CI → Auth.js），不用调整。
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
- 真实数据库测试的保护（`TEST_DATABASE_URL` 只能指向 `test` 库）。

### 3.4 `/create-pr`, sub-agents and the test-writer（#42、#23）

- `/create-pr` 从 v1 到 v3 改了什么，每次是哪次真实运行暴露的问题（看 `7955013`、`6a410c7` 的提交说明）。我在 #42 审核里指出它写死了 reviewer。
- `security-reviewer`：一个只读的 sub-agent，按 OWASP 审 diff。举一个它抓到的真实问题。
- `test-writer`：只写失败测试，不写实现。你在 T10（管理后台）用它从固定契约生成红色测试（`docs/p3/notes-t10.md`）。

**可以直接粘贴给你的 Claude Code 的提示词：**

```
Read docs/p3/blog/draft.md and docs/p3/blog/guide-for-sijia.md. Help me write the four sections
marked <!-- Sijia --> in draft.md (250–350 words each, first person, English). Use only facts you can verify in this
repository or with gh api: PR numbers, commit SHAs, file names. For each section, find one concrete
example where Claude Code got something wrong and what we changed because of it. Show me each
section before writing it into draft.md, and don't change the other sections.
```

---

## 4. Sprint 文档（`docs/p3/sprints/`）

作业要求每个 sprint 有计划和回顾，**每人每个 sprint 至少 3 次异步站会**。我已经写了框架和我的部分，你的部分在 `<!-- Sijia: ... -->` 注释那里：

- **站会**：
  - 你发给我的进度文件（比如那份 14 个问题的交接文件、T10/T11 笔记），可以放进 `docs/p3/sprints/standups/YYYY-MM-DD-sijia-*.md`，在 sprint 文档里链接；
  - 或者直接在 sprint 文档里写几条：日期、做完了什么、接下来做什么、卡在哪里。
  - **不要编**没发生过的站会。Sprint 1 如果只有两三天有进展，就如实写，像我那部分一样注明"根据 git 历史整理"。
- **回顾**：Sprint 1（11/28）和 Sprint 2（12/9）各写几条：做得好的、不好的、下次怎么改。

---

## 5. 个人反思（500 字）

新建 `docs/p3/reflections/sijia.md`，英文，约 500 字。评分标准要求 "500-word reflections with specific Claude Code insights"，所以重点写 Claude Code 带来的具体体会，比如：

- 哪个功能（hook、skill、sub-agent、MCP）对你帮助最大，举例说明；
- Claude 让你意外的一次（好的或坏的）；
- 结对协作和 writer/reviewer 的体验；
- 如果重来一次，你会怎么用 Claude Code。

这是你个人的反思，写你自己的真实体会就好。

---

有问题微信找我。谢谢！🙏

# 需要你审批的 PR（Haoran 的，12/4）

发给：Sijia（@Sijia711）· 来自：Haoran（@CharlieRK）

你的链已经全部合进 `main` 了（#42、#37、#38、#39、#40、#41、#44），谢谢！现在轮到我的 PR。`main` 要求 1 个批准，GitHub 不允许作者批准自己的 PR，所以**这些都需要你点 Approve**。合并由我来点，你不用管。

按你之前说的，**简单审一下就行**：看一眼改动范围对不对、CI 是不是全绿，有明显问题就留言，没问题就 Approve。

**12/9 是你最后一个工作日**，之后就没人能批准我的 PR 了。所以麻烦在 12/9 前把下面这些都批完。

---

## 0. 你自己的 #61：冲突修复还没推上来

GitHub 上 #61 还停在 `bac4a78`（03:54 UTC），显示**有冲突**。你说改好了，可能本地还没 push：

```bash
git status && git log --oneline -3 && git push
```

推上来后我核对一下就合并：保留 #44 加的 4 行，"Dependency advisories" 那行换成 "resolved (#35)"。

---

## 1. 现在就可以审（没有冲突，CI 全绿）

| PR | 内容 | 大小 | 看什么 |
|---|---|---|---|
| [#58](https://github.com/CharlieRK/buddyup/pull/58) | AGENTS.md §8 DoD 加 5 条安全项（#21） | 1 个文件 | 5 条内容是否合理 |
| [#59](https://github.com/CharlieRK/buddyup/pull/59) | 新 README：Mermaid 架构图、CI 徽章、本地运行、Claude Code 用法（Closes #27） | 1 个文件 | 你的 hooks、`/create-pr`、sub-agents、MCP 那张表写得对不对；你的 "Demo data" 一节原样保留了 |
| [#60](https://github.com/CharlieRK/buddyup/pull/60) | 你写的 4 个 store 接上真实数据库（join requests、reports、admin、profile），加 15 个真实数据库集成测试（含所有并发场景） | 10 个文件 | 只改了每个 `*-store.ts` 的下半部分，上面的类型和契约注释没动；`reopenWithdrawnRequest` 按你的契约第 5 点保留原 `createdAt` |
| [#45](https://github.com/CharlieRK/buddyup/pull/45) | 创建活动 API + 表单（#7） | 27 个文件 | 已经重新接到 `main` 上，见下面 §2 |

---

## 2. 我的两条链：怎么处理的，什么时候审

我的 PR 当初是从你**旧版**的 #37 / #41 分出来的，里面带着你旧版的提交，跟 `main` 有 14–22 个冲突。我的做法是**只把我自己写的提交重新接到最新的 `main` 上**（`git rebase --onto`），丢掉带进来的旧提交。这样每个 PR 只剩自己的改动。这些都是我自己的分支，所以用了 `--force-with-lease`，**没有碰你的任何分支**。

副作用：你之前对 #45、#47、#49 的批准都失效了，需要重新批。

| 顺序 | PR | 状态 | 你什么时候审 |
|---|---|---|---|
| 1 | [#45](https://github.com/CharlieRK/buddyup/pull/45) 创建活动（#7） | **已完成**：13 个提交接到 `main` 上，唯一冲突是 `db.ts`（旧的 `TODO(#1)` stub 换成 `main` 上 #36 的真实客户端）；加了一个 `style` 提交（120 列格式化）。测试 1444/1444、`tsc`、lint、E2E 都通过 | **现在** |
| 2 | [#47](https://github.com/CharlieRK/buddyup/pull/47) Explore（#8） | #45 合并后我再接 | 我在微信说一声后 |
| 3 | [#49](https://github.com/CharlieRK/buddyup/pull/49) TopNav（#46） | #47 合并后 | 同上 |
| 4 | [#57](https://github.com/CharlieRK/buddyup/pull/57) 首页（#54） | #49 合并后 | 同上 |
| 5 | [#48](https://github.com/CharlieRK/buddyup/pull/48) 活动详情（#9） | 第一条链进 `main` 后 | 同上 |
| 6 | [#50](https://github.com/CharlieRK/buddyup/pull/50) OpenAPI（#18） | #48 合并后 | 同上 |

**为什么一个一个来：** 每推一次代码，之前的批准就会失效。所以我每处理好一个就告诉你，你再审那一个，免得白批。

---

## 3. 审批步骤（提醒）

1. 打开 PR → **Files changed**；
2. 右上角 **Review changes** → 选 **Approve**（有问题就选 Comment 或 Request changes 并写原因）→ **Submit review**。

C.L.E.A.R. 格式可以简写，比如一句 "Scope matches #7, CI green, LGTM"。

---

## 4. 之后

全部合完后，我们一起做最终验收：`main` 上 8 个 CI 阶段全绿，真实数据库测试第一次在 CI 里跑通，生产 URL 上是真正的应用，截图，然后录视频。到时候再约时间。

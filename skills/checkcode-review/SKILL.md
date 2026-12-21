---
name: checkcode-review
description: Deprecated alias for the CheckCode stage router. Use checkcode-check, checkcode-suggest, or checkcode-apply instead.
---

# Deprecated

This skill has been split into three stages:

- `checkcode-check` - measure and report
- `checkcode-suggest` - diagnose and write a plan
- `checkcode-apply` - implement an approved plan

Do not execute a review from this alias. Route to the appropriate stage, or use `checkcode` when the stage is unclear.

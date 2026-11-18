---
name: security-install-review
description: Review and safely stage installations of Codex skills, MCP servers, plugins, CLIs, packages, and executable tools. Use whenever the user asks to install, connect, enable, update, or run unfamiliar third-party components.
---

# Security Install Review

Apply this workflow before changing the user's active Codex environment. Security scanners are signals, not proof; never describe a component as 100% safe.

## 1. Define exact scope

- Record the requested owner, repository or registry, package name, exact version/tag/commit, and exact subdirectory.
- Resolve naming conflicts before writing. Prefer project-scoped installation when scope or ownership is ambiguous.
- Do not install a whole repository when the user requested one skill.
- Do not add auto-update, hooks, startup entries, scheduled jobs, telemetry, or credentials unless explicitly requested.

## 2. Establish provenance

- Prefer the vendor's official repository, registry page, signed release, and documentation.
- Confirm repository owner, fork status, tag-to-commit mapping, package metadata, and declared runtime requirements.
- Pin immutable versions or commits. Avoid `latest`, unversioned `npx`, mirrors, and generic installers.
- Download first when possible. Verify published SHA-256/SHA-512, signatures, or registry integrity before execution.

## 3. Back up and inventory

- Record existing skills and deterministic fingerprints before changes.
- Back up only files that may be modified, including Codex configuration. Never print secrets.
- Preserve unrelated edits and existing skills. Never overwrite a conflict silently.

## 4. Static review before execution

- Inventory every file in the requested component.
- Read the skill's complete instruction document, manifests, hooks, install scripts, package lifecycle scripts, MCP instructions, and executable entry points.
- Search for shell execution, subprocess creation, persistence, network access, credential access, obfuscation, destructive file operations, broad filesystem access, and instructions that bypass review.
- Run an approved static scanner in offline/no-LLM mode when available. Do not let an author's baseline suppress findings automatically.
- Investigate findings manually. A clean scan does not replace review.

## 5. Isolate executable tools

- Prefer a dedicated virtual environment, tool directory, container, or project scope.
- Keep tools out of global PATH unless the user requests otherwise.
- Do not install compilers, privileged helpers, kernel/network filters, or additional runtimes merely to force an incompatible package to build; stop and report the packaging blocker.
- Do not provide API keys for static analysis. Never reuse or invent credentials.

## 6. MCP review

- Prefer a reviewed, pinned Cisco MCP Scanner release for MCP surface analysis when it is compatible with the host. If it cannot be installed without an unreviewed source build, leave the MCP disconnected and report the blocker.
- Enumerate the server's tools, prompts, resources, instructions, transport, authentication, redirects, and domains before connection.
- Scan the complete exposed surface where possible and manually review high-impact tools.
- Do not send private data during testing.
- If authentication or OAuth prevents inspection, leave the MCP disconnected and ask the user at the authorization checkpoint.
- Add MCP configuration only after a clean-enough review and an explicit connection decision.

## 7. Install minimally and verify

- Copy only reviewed files and apply narrowly scoped local guardrails when required.
- Validate skill structure and trigger metadata.
- Test tools with synthetic, non-sensitive fixtures. Test denied behavior as well as expected behavior.
- Recompute fingerprints for all pre-existing protected skills and configuration; investigate any unexpected change.
- Report versions, paths, scan limitations, modifications, connection status, rollback location, and any remaining manual action.

## Stop conditions

Stop rather than bypass controls when provenance is ambiguous, an integrity check fails, an unexpected lifecycle script appears, a package requires an unreviewed source build, privileged changes are requested without authorization, or complete MCP inspection is blocked by authentication.

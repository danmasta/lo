---
sidebar_position: 2
---
# Installation
## Install
### Reference a Tag or Commit
```sh
npm install lo@danmasta/lo#v0.0.10 --save
```
*Does not support sub-package installs for multiple conflicting versions*

### Reference a Semver Range
```sh
npm install lo@danmasta/lo#semver:^v0.0.10 --save
```
*Supports sub-package installs for multiple conflicting versions*

### npm 12+
Since npm 12, git dependencies are [disabled by default](https://docs.npmjs.com/cli/v12/using-npm/config#allow-git). Use the `allow-git` flag to enable git installs for your project
```sh
npm install lo@danmasta/lo#semver:^v0.0.10 --save --allow-git=root
```

## Git Repos as Dependencies
You can install npm dependencies directly from [GitHub](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#github-urls). When [installing an npm package via git](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#git-urls-as-dependencies), there are two different patterns for specifying versions:
* [Commit-ish](#commit-ish)
* [Semver](#semver)

### Commit-ish
You can use the version format `#<commit-ish>` to reference any commit directly. This could be a branch, tag, or commit SHA:
```sh
#main
#v0.0.10
#99457d6
```
This pattern works great for most use cases where you are depending on the repo at the root of your project. However, if there are other dependencies which depend on the same repo, also using the commit-ish tag, then npm will only resolve the latest referenced commit and install one time. Any other sub-package versions are ignored.

If you are a library author, you should consider using the [semver](#semver) pattern instead, to ensure the correct sub-version can be installed regardless of any resolved version from the parent project or other dependencies.

### Semver
You can use the version format `#semver:<range>` to reference any valid [semver range](https://docs.npmjs.com/cli/v11/configuring-npm/package-json#dependencies). Semver tags will be treated like regular npm dependencies and support sub-package installs for handling different versions. npm will search the repo for tags or refs that match the range and install the latest satisfiable version if found.
```sh
#semver:^v0.0.10
```

## Why Install from GitHub
This package can be installed directly from GitHub, and is not published to the npm registry. The main reasons are to avoid extra supply-chain risks, as well as the unlimited financial liability from the indemnity clause in the npm terms for publishers. Here are a few reasons why you may not want to publish to a third-party registry like npm either:

### Avoids an extra supply-chain vulnerability
A registry is a second place the package can be attacked. A stolen publish token or compromised account can push a tarball with code that does not exist in the source repo, and users have no easy way to tell. Installing from GitHub means the code you install is exactly the code at that tag or SHA in the repo, which can be easily audited

### Unlimited liability
The npm [terms](https://docs.npmjs.com/policies/open-source-terms) require publishers to indemnify npm for "all liability" from third-party claims, with no limit. A single disputed contribution could expose an author to unlimited legal costs

### Settlement control
Publishers also cannot settle a claim without written consent from npm, while the GitHub [terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) give the author sole control of defense and settlement

### Ability to respond to claims
If there does happen to be a legal claim against a release, the author needs to be able to remove that code or version right away. npm [restricts unpublishing](https://docs.npmjs.com/policies/unpublish) after 72 hours if the package has dependents, more than 300 weekly downloads, or more than one owner, so the author stays liable for content they cannot remove/revoke themselves. On GitHub the author can delete a tag, release, or commit directly (if needed)

### Common in other ecosystems
Go, Rust, Zig, Deno, Bun, Python, and others all support installing directly from source natively

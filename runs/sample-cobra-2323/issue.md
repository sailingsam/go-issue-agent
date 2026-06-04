# Issue spf13/cobra#2323: Refactor: make minUsagePadding a constant
State: closed
URL: https://github.com/spf13/cobra/issues/2323

## Description
### Summary

The variable [minUsagePadding](https://github.com/spf13/cobra/blob/main/command.go#L560) is currently defined as a package-level variable, but it represents a fixed configuration value that never changes at runtime.
It would be more idiomatic and safer in Go to define it as a constant.

### Current Code

```go
var minUsagePadding = 25
```

### Proposed Change

Change it to:

```go
const minUsagePadding = 25
```

### Rationale

* The value is immutable and conceptually a compile-time constant.
* Using `const` makes the intention clearer to readers and contributors.
* It prevents any accidental modification at runtime and improves code safety.

### Impact

This change is fully backward compatible and has no functional impact on behavior.
It only improves clarity and maintainability of the codebase.

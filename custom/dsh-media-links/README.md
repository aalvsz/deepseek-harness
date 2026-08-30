# DSH MEDIA links

Adds direct downloads for assistant Markdown links of the form:

```markdown
[report.docx](MEDIA:/absolute/path/to/report.docx)
```

The Web host injects a per-process random token into the boot page and requires it on the local download route. Requests support only `GET` and `HEAD`, require an absolute path resolving to a regular readable file, disable caching and MIME sniffing, and force `Content-Disposition: attachment`.

The installed conversation client bundle is patched so `MEDIA:` destinations are converted to the authenticated same-origin route before Markdown parsing. Re-apply the patch after updating `@deepseek-ai/dsh` or reinstalling dependencies.

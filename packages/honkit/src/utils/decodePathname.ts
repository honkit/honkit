/**
 * Decode each segment of a pathname: "my%20page.md" -> "my page.md"
 * Returns the pathname as it is when it is malformed,
 * or when a decoded segment would add a path separator (%2F).
 */
export function decodePathname(pathname: string): string {
    try {
        const segments = pathname.split("/").map((segment) => decodeURIComponent(segment));
        return segments.some((segment) => /[\\/]/.test(segment)) ? pathname : segments.join("/");
    } catch {
        return pathname;
    }
}

package com.pixuli.app;

import android.app.Activity;
import android.content.Intent;
import android.content.UriPermission;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.documentfile.provider.DocumentFile;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Android SAF 工作区：用户选择本机文件夹并持久授权，供 Mobile 工作区读写。
 * 对应产品 D2.12（沙箱默认 + 可选本机文件夹）。
 */
@CapacitorPlugin(name = "PixuliSafWorkspace")
public class PixuliSafWorkspacePlugin extends Plugin {

    @PluginMethod
    public void pickDirectory(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        startActivityForResult(call, intent, "pickDirectoryResult");
    }

    @ActivityCallback
    private void pickDirectoryResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("cancelled");
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) {
            call.reject("cancelled");
            return;
        }
        final int takeFlags =
            result.getData().getFlags()
                & (Intent.FLAG_GRANT_READ_URI_PERMISSION
                    | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            getContext()
                .getContentResolver()
                .takePersistableUriPermission(uri, takeFlags);
        } catch (SecurityException error) {
            call.reject("Folder permission denied", error);
            return;
        }

        DocumentFile root = DocumentFile.fromTreeUri(getContext(), uri);
        if (root == null || !root.canRead()) {
            call.reject("Folder permission denied");
            return;
        }

        JSObject out = new JSObject();
        out.put("uri", uri.toString());
        String name = root.getName();
        out.put("displayName", name != null && !name.isEmpty() ? name : "folder");
        call.resolve(out);
    }

    @PluginMethod
    public void hasAccess(PluginCall call) {
        Uri uri = parseUri(call);
        if (uri == null) {
            return;
        }
        JSObject out = new JSObject();
        out.put("granted", hasPersistedAccess(uri));
        call.resolve(out);
    }

    @PluginMethod
    public void getDisplayName(PluginCall call) {
        Uri uri = parseUri(call);
        if (uri == null) {
            return;
        }
        DocumentFile root = DocumentFile.fromTreeUri(getContext(), uri);
        if (root == null) {
            call.reject("Folder permission denied");
            return;
        }
        JSObject out = new JSObject();
        String name = root.getName();
        out.put("displayName", name != null && !name.isEmpty() ? name : "folder");
        call.resolve(out);
    }

    @PluginMethod
    public void readFile(PluginCall call) {
        Uri uri = parseUri(call);
        String relativePath = requirePath(call);
        if (uri == null || relativePath == null) {
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile file = findFile(requireRoot(uri), relativePath, false);
                        if (file == null || !file.isFile()) {
                            call.reject("file not found: " + relativePath);
                            return;
                        }
                        try (InputStream input =
                            getContext().getContentResolver().openInputStream(file.getUri())) {
                            if (input == null) {
                                call.reject("cannot open file: " + relativePath);
                                return;
                            }
                            byte[] bytes = readAll(input);
                            JSObject out = new JSObject();
                            out.put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
                            call.resolve(out);
                        }
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    @PluginMethod
    public void writeFile(PluginCall call) {
        Uri uri = parseUri(call);
        String relativePath = requirePath(call);
        String data = call.getString("data");
        if (uri == null || relativePath == null) {
            return;
        }
        if (data == null) {
            call.reject("missing data");
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile file = ensureFile(requireRoot(uri), relativePath);
                        try (OutputStream output =
                            getContext().getContentResolver().openOutputStream(file.getUri(), "wt")) {
                            if (output == null) {
                                call.reject("cannot open file for write: " + relativePath);
                                return;
                            }
                            output.write(Base64.decode(data, Base64.DEFAULT));
                            output.flush();
                        }
                        call.resolve();
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    /**
     * 同树内复制文件（流式，不经 JS base64）。用于 checkpoint 拷贝。
     */
    @PluginMethod
    public void copyFile(PluginCall call) {
        Uri uri = parseUri(call);
        String fromPath = call.getString("fromPath");
        String toPath = call.getString("toPath");
        if (uri == null) {
            return;
        }
        if (fromPath == null || toPath == null) {
            call.reject("missing fromPath/toPath");
            return;
        }
        final String fromNormalized = normalizeRelativePath(fromPath);
        final String toNormalized = normalizeRelativePath(toPath);
        if (fromNormalized.isEmpty() || toNormalized.isEmpty()) {
            call.reject("invalid fromPath/toPath");
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile root = requireRoot(uri);
                        DocumentFile src = findFile(root, fromNormalized, false);
                        if (src == null || !src.isFile()) {
                            call.reject("file not found: " + fromNormalized);
                            return;
                        }
                        DocumentFile dest = ensureFile(root, toNormalized);
                        try (
                            InputStream input =
                                getContext().getContentResolver().openInputStream(src.getUri());
                            OutputStream output =
                                getContext()
                                    .getContentResolver()
                                    .openOutputStream(dest.getUri(), "wt")
                        ) {
                            if (input == null || output == null) {
                                call.reject("cannot open streams for copy");
                                return;
                            }
                            byte[] buffer = new byte[8192];
                            int read;
                            while ((read = input.read(buffer)) != -1) {
                                output.write(buffer, 0, read);
                            }
                            output.flush();
                        }
                        call.resolve();
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    @PluginMethod
    public void deleteFile(PluginCall call) {
        Uri uri = parseUri(call);
        String relativePath = requirePath(call);
        if (uri == null || relativePath == null) {
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile file = findFile(requireRoot(uri), relativePath, false);
                        if (file == null) {
                            call.resolve();
                            return;
                        }
                        if (!file.delete()) {
                            call.reject("delete failed: " + relativePath);
                            return;
                        }
                        call.resolve();
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    /**
     * 递归删除目录（含内容）。用于 checkpoint 清旧，避免 JS 侧逐文件 IPC。
     * 路径不存在视为成功。
     */
    @PluginMethod
    public void removeDir(PluginCall call) {
        Uri uri = parseUri(call);
        String relativePath = requirePath(call);
        if (uri == null || relativePath == null) {
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile root = requireRoot(uri);
                        DocumentFile target = findFile(root, relativePath, true);
                        if (target == null) {
                            // 兼容：路径可能曾是文件，或已被删
                            DocumentFile asAny = findFile(root, relativePath, false);
                            if (asAny == null) {
                                call.resolve();
                                return;
                            }
                            if (!deleteRecursive(asAny)) {
                                call.reject("removeDir failed: " + relativePath);
                                return;
                            }
                            call.resolve();
                            return;
                        }
                        if (!deleteRecursive(target)) {
                            call.reject("removeDir failed: " + relativePath);
                            return;
                        }
                        call.resolve();
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    @PluginMethod
    public void exists(PluginCall call) {
        Uri uri = parseUri(call);
        String relativePath = requirePath(call);
        if (uri == null || relativePath == null) {
            return;
        }
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile file = findFile(requireRoot(uri), relativePath, false);
                        JSObject out = new JSObject();
                        out.put("exists", file != null);
                        call.resolve(out);
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    @PluginMethod
    public void listFiles(PluginCall call) {
        Uri uri = parseUri(call);
        if (uri == null) {
            return;
        }
        String relativeDir = normalizeRelativePath(call.getString("path", ""));
        boolean recursive = Boolean.TRUE.equals(call.getBoolean("recursive", false));
        getBridge()
            .execute(
                () -> {
                    try {
                        DocumentFile root = requireRoot(uri);
                        DocumentFile dir =
                            relativeDir.isEmpty() ? root : findFile(root, relativeDir, true);
                        if (dir == null || !dir.isDirectory()) {
                            JSObject out = new JSObject();
                            out.put("files", new JSArray());
                            call.resolve(out);
                            return;
                        }
                        List<String> files = new ArrayList<>();
                        collectFiles(dir, relativeDir, recursive, files);
                        JSArray listed = new JSArray();
                        for (String file : files) {
                            listed.put(file);
                        }
                        JSObject out = new JSObject();
                        out.put("files", listed);
                        call.resolve(out);
                    } catch (Exception error) {
                        rejectIo(call, error);
                    }
                }
            );
    }

    /** 先删子项再删自身；DocumentFile 目录通常需清空后才能 delete。 */
    private boolean deleteRecursive(DocumentFile file) {
        if (file.isDirectory()) {
            DocumentFile[] children = file.listFiles();
            if (children != null) {
                for (DocumentFile child : children) {
                    if (!deleteRecursive(child)) {
                        return false;
                    }
                }
            }
        }
        return file.delete();
    }

    private void collectFiles(
        DocumentFile dir,
        String relativeDir,
        boolean recursive,
        List<String> out
    ) {
        DocumentFile[] children = dir.listFiles();
        if (children == null) {
            return;
        }
        for (DocumentFile child : children) {
            String name = child.getName();
            if (name == null || name.isEmpty()) {
                continue;
            }
            String childRelative =
                relativeDir.isEmpty() ? name : relativeDir + "/" + name;
            if (child.isDirectory()) {
                if (recursive) {
                    collectFiles(child, childRelative, true, out);
                }
            } else if (child.isFile()) {
                out.add(childRelative);
            }
        }
    }

    private DocumentFile requireRoot(Uri uri) {
        if (!hasPersistedAccess(uri)) {
            throw new SecurityException("Folder permission denied");
        }
        DocumentFile root = DocumentFile.fromTreeUri(getContext(), uri);
        if (root == null || !root.canRead()) {
            throw new SecurityException("Folder permission denied");
        }
        return root;
    }

    private boolean hasPersistedAccess(Uri uri) {
        String target = uri.toString();
        for (UriPermission permission :
            getContext().getContentResolver().getPersistedUriPermissions()) {
            if (permission.getUri().toString().equals(target)
                && permission.isReadPermission()
                && permission.isWritePermission()) {
                return true;
            }
            // tree URI 权限也可能以不同编码存在，再比 DocumentFile 可读性
        }
        DocumentFile root = DocumentFile.fromTreeUri(getContext(), uri);
        return root != null && root.canRead() && root.canWrite();
    }

    private DocumentFile findFile(
        DocumentFile root,
        String relativePath,
        boolean directoryOnly
    ) {
        String normalized = normalizeRelativePath(relativePath);
        if (normalized.isEmpty()) {
            return directoryOnly ? root : null;
        }
        DocumentFile current = root;
        String[] segments = normalized.split("/");
        for (int i = 0; i < segments.length; i++) {
            String segment = segments[i];
            if (segment.isEmpty()) {
                continue;
            }
            DocumentFile next = current.findFile(segment);
            if (next == null) {
                return null;
            }
            boolean last = i == segments.length - 1;
            if (last) {
                if (directoryOnly && !next.isDirectory()) {
                    return null;
                }
                return next;
            }
            if (!next.isDirectory()) {
                return null;
            }
            current = next;
        }
        return null;
    }

    private DocumentFile ensureFile(DocumentFile root, String relativePath) {
        String normalized = normalizeRelativePath(relativePath);
        if (normalized.isEmpty() || normalized.endsWith("/")) {
            throw new IllegalArgumentException("invalid file path");
        }
        String[] segments = normalized.split("/");
        DocumentFile current = root;
        for (int i = 0; i < segments.length - 1; i++) {
            String segment = segments[i];
            if (segment.isEmpty()) {
                continue;
            }
            DocumentFile next = current.findFile(segment);
            if (next == null) {
                next = current.createDirectory(segment);
            }
            if (next == null || !next.isDirectory()) {
                throw new IllegalStateException("cannot create directory: " + segment);
            }
            current = next;
        }
        String fileName = segments[segments.length - 1];
        DocumentFile existing = current.findFile(fileName);
        if (existing != null) {
            if (existing.isDirectory()) {
                throw new IllegalStateException("path is a directory: " + relativePath);
            }
            return existing;
        }
        DocumentFile created = current.createFile(guessMime(fileName), fileName);
        if (created == null) {
            throw new IllegalStateException("cannot create file: " + relativePath);
        }
        return created;
    }

    private static String guessMime(String fileName) {
        String lower = fileName.toLowerCase(Locale.US);
        int dot = lower.lastIndexOf('.');
        if (dot < 0 || dot == lower.length() - 1) {
            return "application/octet-stream";
        }
        String ext = lower.substring(dot + 1);
        switch (ext) {
            case "jpg":
            case "jpeg":
                return "image/jpeg";
            case "png":
                return "image/png";
            case "gif":
                return "image/gif";
            case "webp":
                return "image/webp";
            case "svg":
                return "image/svg+xml";
            case "pdf":
                return "application/pdf";
            case "md":
            case "markdown":
                return "text/markdown";
            case "txt":
                return "text/plain";
            case "json":
                return "application/json";
            case "mp4":
                return "video/mp4";
            case "webm":
                return "video/webm";
            case "mov":
                return "video/quicktime";
            default:
                return "application/octet-stream";
        }
    }

    private Uri parseUri(PluginCall call) {
        String raw = call.getString("uri");
        if (raw == null || raw.trim().isEmpty()) {
            call.reject("missing uri");
            return null;
        }
        try {
            return Uri.parse(raw);
        } catch (Exception error) {
            call.reject("invalid uri", error);
            return null;
        }
    }

    private String requirePath(PluginCall call) {
        String path = call.getString("path");
        if (path == null) {
            call.reject("missing path");
            return null;
        }
        return normalizeRelativePath(path);
    }

    private static String normalizeRelativePath(String path) {
        if (path == null) {
            return "";
        }
        String normalized = path.replace('\\', '/');
        while (normalized.startsWith("/")) {
            normalized = normalized.substring(1);
        }
        return normalized;
    }

    private static byte[] readAll(InputStream input) throws Exception {
        byte[] buffer = new byte[8192];
        int read;
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        while ((read = input.read(buffer)) != -1) {
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    private void rejectIo(PluginCall call, Exception error) {
        String message = error.getMessage();
        if (message == null || message.isEmpty()) {
            message = "saf io failed";
        }
        if (error instanceof SecurityException) {
            call.reject(message, error);
            return;
        }
        call.reject(message, error);
    }
}

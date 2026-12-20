"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Eye, ImagePlus, Pencil, Search, Trash2, Upload, X } from "lucide-react";
import { adminFetch, getCsrfToken } from "@/lib/security/admin-fetch";

type Category = {
  id: string;
  name: string;
  slug: string;
};

type Photo = {
  id: string;
  title: string;
  description: string | null;
  image_path: string;
  thumbnail_path: string | null;
  image_url: string | null;
  thumbnail_url: string | null;
  category_id: string;
  event_name: string | null;
  is_published: boolean;
  created_at: string;
  categories?: Category | null;
};

const MAX_BULK_SELECT = 25;

export default function AdminGalleryPage() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Multi-upload state
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadCategoryId, setUploadCategoryId] = useState("");
  const [uploadEventName, setUploadEventName] = useState("");
  const [uploadPublished, setUploadPublished] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Selection, preview, edit
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<Photo | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editEventName, setEditEventName] = useState("");
  const [editPublished, setEditPublished] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [replacingImage, setReplacingImage] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/categories");
      const data = (await res.json()) as { categories?: Category[] };
      if (res.ok && data.categories) {
        setCategories(data.categories);
        if (!uploadCategoryId && data.categories.length > 0) {
          setUploadCategoryId(data.categories[0].id);
        }
      }
    } catch {
      // Handled when loading photos
    }
  }, [uploadCategoryId]);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        q: query.trim(),
        status: statusFilter
      });
      if (categoryFilter !== "all") params.set("categoryId", categoryFilter);

      const res = await fetch(`/api/admin/photos?${params.toString()}`);
      const data = (await res.json()) as {
        photos?: Photo[];
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Photos could not be loaded.");
      setPhotos(data.photos ?? []);
      setTotal(data.total ?? 0);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photos could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [page, query, categoryFilter, statusFilter]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPreviewPhoto(null);
        setEditingPhoto(null);
        setShowUpload(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploadFiles.length === 0) {
      setError("Select at least one JPEG, PNG, or WebP image.");
      return;
    }
    if (!uploadCategoryId) {
      setError("Create a category first before uploading photos.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError("");
    setToast("");

    try {
      const formData = new FormData();
      uploadFiles.forEach((file) => formData.append("files", file));
      formData.append("title", uploadTitle);
      formData.append("description", uploadDescription);
      formData.append("category_id", uploadCategoryId);
      formData.append("event_name", uploadEventName);
      formData.append("is_published", String(uploadPublished));

      const csrfToken = await getCsrfToken();
      const result = await new Promise<{ ok: boolean; status: number; body: { error?: string; photos?: Photo[] } }>(
        (resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/admin/photos");
          xhr.setRequestHeader("X-Requested-With", "fetch");
          xhr.setRequestHeader("x-csrf-token", csrfToken);
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              setUploadProgress(Math.round((e.loaded / e.total) * 100));
            }
          };
          xhr.onload = () => {
            try {
              const parsed = JSON.parse(xhr.responseText) as { error?: string; photos?: Photo[] };
              resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, body: parsed });
            } catch {
              reject(new Error("Invalid server response during upload."));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during upload."));
          xhr.send(formData);
        }
      );

      if (!result.ok) {
        throw new Error(result.body.error || "Upload failed.");
      }

      setToast(`Uploaded ${result.body.photos?.length ?? uploadFiles.length} photo(s).`);
      setShowUpload(false);
      setUploadFiles([]);
      setUploadTitle("");
      setUploadDescription("");
      setUploadEventName("");
      setUploadPublished(false);
      setPage(1);
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  function openEdit(photo: Photo) {
    setEditingPhoto(photo);
    setEditTitle(photo.title);
    setEditDescription(photo.description ?? "");
    setEditCategoryId(photo.category_id);
    setEditEventName(photo.event_name ?? "");
    setEditPublished(photo.is_published);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPhoto) return;
    setSavingEdit(true);
    setError("");
    setToast("");
    try {
      const res = await adminFetch("/api/admin/photos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingPhoto.id,
          title: editTitle,
          description: editDescription,
          category_id: editCategoryId,
          event_name: editEventName,
          is_published: editPublished
        })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not update photo.");
      setToast("Photo updated.");
      setEditingPhoto(null);
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update photo.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function replacePhotoImage(file: File) {
    if (!editingPhoto) return;
    setReplacingImage(true);
    setError("");
    setToast("");
    try {
      const formData = new FormData();
      formData.append("id", editingPhoto.id);
      formData.append("file", file);
      const res = await adminFetch("/api/admin/photos", {
        method: "PATCH",
        body: formData
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not replace image.");
      setToast("Image replaced.");
      setEditingPhoto(null);
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not replace image.");
    } finally {
      setReplacingImage(false);
    }
  }

  async function deleteSingle(photo: Photo) {
    if (!window.confirm(`Delete "${photo.title}"? This removes the image from storage permanently.`)) return;
    setError("");
    setToast("");
    try {
      const res = await adminFetch(`/api/admin/photos?id=${encodeURIComponent(photo.id)}`, {
        method: "DELETE"
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not delete photo.");
      setToast("Photo deleted.");
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete photo.");
    }
  }

  async function deleteSelected() {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected photo(s)? This cannot be undone.`)) return;
    setError("");
    setToast("");
    try {
      let res = await adminFetch("/api/admin/photos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds })
      });
      let data = (await res.json()) as { error?: string; code?: string; deleted?: number };
      if (res.status === 403 && data.code === "REAUTH_REQUIRED") {
        const pwd = window.prompt("Re-enter your admin password to confirm bulk deletion:");
        if (!pwd) return;
        const reauth = await adminFetch("/api/admin/auth/reauth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pwd })
        });
        if (!reauth.ok) throw new Error("Password verification failed.");
        res = await adminFetch("/api/admin/photos", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: selectedIds })
        });
        data = (await res.json()) as { error?: string; deleted?: number };
      }
      if (!res.ok) throw new Error(data.error || "Bulk delete failed.");
      setToast(`Deleted ${data.deleted ?? selectedIds.length} photo(s).`);
      await loadPhotos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk delete failed.");
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= MAX_BULK_SELECT) return cur;
      return [...cur, id];
    });
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="dashboard-content">
      <div className="content-manager-heading">
        <div>
          <p className="eyebrow dark">MEDIA LIBRARY</p>
          <h2>Photo Gallery</h2>
          <p>Upload, organize, publish, and manage event photography stored in the private gallery bucket.</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          {selectedIds.length > 0 && (
            <button className="plain-button" style={{ color: "#a73535" }} type="button" onClick={() => void deleteSelected()}>
              <Trash2 size={14} /> Delete selected ({selectedIds.length})
            </button>
          )}
          <button className="button gold" type="button" onClick={() => setShowUpload(true)}>
            <ImagePlus size={15} /> Add Photos
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {toast && (
        <p className="form-notice" role="status">
          {toast}
        </p>
      )}

      <section className="panel">
        <div className="enquiry-controls">
          <label className="enquiry-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search photos by title"
            />
          </label>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by publication status"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="unpublished">Unpublished</option>
          </select>
        </div>

        {loading ? (
          <div className="admin-photo-grid" style={{ padding: 20 }}>
            {[1, 2, 3, 4].map((n) => (
              <div className="skeleton-card" key={n} />
            ))}
          </div>
        ) : photos.length === 0 ? (
          <div className="table-state">No photos match this filter. Click &ldquo;Add Photos&rdquo; to upload.</div>
        ) : (
          <>
            <div className="admin-photo-grid">
              {photos.map((photo) => {
                const checked = selectedIds.includes(photo.id);
                return (
                  <article className="admin-photo-card" key={photo.id}>
                    <div className="admin-photo-thumb">
                      <input
                        type="checkbox"
                        className="photo-select-box"
                        checked={checked}
                        onChange={() => toggleSelect(photo.id)}
                        aria-label={`Select ${photo.title}`}
                      />
                      {photo.thumbnail_url ? (
                        <img src={photo.thumbnail_url} alt={photo.title} />
                      ) : (
                        <div className="content-record-placeholder">R</div>
                      )}
                    </div>
                    <div className="admin-photo-meta">
                      <b>{photo.title}</b>
                      <small>{photo.categories?.name ?? "Uncategorized"}</small>
                      <span className={photo.is_published ? "published-state" : "draft-state"}>
                        {photo.is_published ? "Published" : "Draft"}
                      </span>
                    </div>
                    <div className="admin-photo-actions">
                      <button type="button" aria-label={`Preview ${photo.title}`} onClick={() => setPreviewPhoto(photo)}>
                        <Eye size={13} />
                      </button>
                      <button type="button" aria-label={`Edit ${photo.title}`} onClick={() => openEdit(photo)}>
                        <Pencil size={13} />
                      </button>
                      <button type="button" aria-label={`Delete ${photo.title}`} onClick={() => void deleteSingle(photo)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="pagination-bar">
              <span>
                Showing page {page} of {totalPages} ({total} total)
              </span>
              <div className="pagination-actions">
                <button className="plain-button" type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <button
                  className="plain-button"
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {showUpload && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-modal-title"
          onClick={() => !uploading && setShowUpload(false)}
        >
          <form className="admin-modal admin-modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={handleUpload}>
            <div className="admin-modal-head">
              <h3 id="upload-modal-title">Add Photos</h3>
              <button type="button" disabled={uploading} onClick={() => setShowUpload(false)} aria-label="Close upload dialog">
                <X size={18} />
              </button>
            </div>
            <div className="content-form-fields" style={{ padding: "14px 0" }}>
              <label>
                Select images (JPEG, PNG, WebP · max 10 MB each, up to 10 files)
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  required
                  onChange={(e) => setUploadFiles(Array.from(e.target.files ?? []))}
                />
              </label>
              <label>
                Title (or base title for multiple files)
                <input
                  required
                  maxLength={160}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                />
              </label>
              <label>
                Category
                <select
                  required
                  value={uploadCategoryId}
                  onChange={(e) => setUploadCategoryId(e.target.value)}
                  style={{ padding: 10, border: "1px solid #e3e5e9" }}
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Event name (optional)
                <input maxLength={160} value={uploadEventName} onChange={(e) => setUploadEventName(e.target.value)} />
              </label>
              <label>
                Description (optional)
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                />
              </label>
              <label className="publish-toggle">
                <input
                  type="checkbox"
                  checked={uploadPublished}
                  onChange={(e) => setUploadPublished(e.target.checked)}
                />
                Publish immediately to public gallery
              </label>
              {uploading && (
                <div className="upload-progress-wrap" aria-live="polite">
                  <div className="upload-progress-bar" style={{ width: `${uploadProgress}%` }} />
                  <span>{uploadProgress}%</span>
                </div>
              )}
            </div>
            <div className="admin-modal-actions">
              <button className="plain-button" type="button" disabled={uploading} onClick={() => setShowUpload(false)}>
                Cancel
              </button>
              <button className="button navy" type="submit" disabled={uploading}>
                <Upload size={14} /> {uploading ? "Uploading..." : "Upload Photos"}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewPhoto && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={previewPhoto.title}
          onClick={() => setPreviewPhoto(null)}
        >
          <div className="admin-modal admin-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-head">
              <h3>{previewPhoto.title}</h3>
              <button type="button" onClick={() => setPreviewPhoto(null)} aria-label="Close preview">
                <X size={18} />
              </button>
            </div>
            {previewPhoto.image_url && (
              <img
                src={previewPhoto.image_url}
                alt={previewPhoto.title}
                style={{ width: "100%", maxHeight: "65vh", objectFit: "contain", background: "#111" }}
              />
            )}
            <p style={{ fontSize: 13, color: "#555", marginTop: 12 }}>
              {previewPhoto.description || "No description."}
            </p>
            <small style={{ color: "#888" }}>
              {previewPhoto.categories?.name ?? "Uncategorized"} ·{" "}
              {previewPhoto.event_name || "No event name"} ·{" "}
              {previewPhoto.is_published ? "Published" : "Draft"}
            </small>
          </div>
        </div>
      )}

      {editingPhoto && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-photo-title"
          onClick={() => setEditingPhoto(null)}
        >
          <form className="admin-modal admin-modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={saveEdit}>
            <div className="admin-modal-head">
              <h3 id="edit-photo-title">Edit Photo</h3>
              <button type="button" onClick={() => setEditingPhoto(null)} aria-label="Close edit dialog">
                <X size={18} />
              </button>
            </div>
            <div className="content-form-fields" style={{ padding: "14px 0" }}>
              <label>
                Title
                <input required maxLength={160} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </label>
              <label>
                Category
                <select
                  required
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  style={{ padding: 10, border: "1px solid #e3e5e9" }}
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Event name
                <input maxLength={160} value={editEventName} onChange={(e) => setEditEventName(e.target.value)} />
              </label>
              <label>
                Description
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </label>
              <label className="publish-toggle">
                <input type="checkbox" checked={editPublished} onChange={(e) => setEditPublished(e.target.checked)} />
                Published on website
              </label>
              <label>
                Replace image file (optional)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={replacingImage}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void replacePhotoImage(f);
                  }}
                />
              </label>
            </div>
            <div className="admin-modal-actions">
              <button className="plain-button" type="button" onClick={() => setEditingPhoto(null)}>
                Cancel
              </button>
              <button className="button navy" type="submit" disabled={savingEdit || replacingImage}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

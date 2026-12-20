"use client";

import { FormEvent, useEffect, useState } from "react";
import { FolderPlus, Pencil, Trash2, X } from "lucide-react";
import { adminFetch } from "@/lib/security/admin-fetch";

type Category = {
  id: string;
  name: string;
  slug: string;
  photo_count: number;
  created_at: string;
};

function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");

  const [reassignSource, setReassignSource] = useState<Category | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState("");

  async function loadCategories() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/categories");
      const data = (await res.json()) as { categories?: Category[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Categories could not be loaded.");
      setCategories(data.categories ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Categories could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCategories();
  }, []);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setToast("");
    try {
      const res = await adminFetch("/api/admin/categories", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingId, name, slug: slug || makeSlug(name) })
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save category.");
      setToast(editingId ? "Category updated." : "Category created.");
      resetForm();
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save category.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(category: Category) {
    setError("");
    setToast("");
    if (category.photo_count > 0) {
      const alternatives = categories.filter((c) => c.id !== category.id);
      if (alternatives.length === 0) {
        setError("Create another category first so you can reassign this category's photos before deleting it.");
        return;
      }
      setReassignSource(category);
      setReassignTargetId(alternatives[0].id);
      return;
    }

    if (!window.confirm(`Delete category "${category.name}"?`)) return;
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/categories?id=${encodeURIComponent(category.id)}`, {
        method: "DELETE"
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not delete category.");
      setToast("Category deleted.");
      if (editingId === category.id) resetForm();
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete category.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmReassignAndDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reassignSource || !reassignTargetId) return;
    setBusy(true);
    setError("");
    setToast("");
    try {
      let res = await adminFetch(
        `/api/admin/categories?id=${encodeURIComponent(reassignSource.id)}&reassignTo=${encodeURIComponent(reassignTargetId)}`,
        { method: "DELETE" }
      );
      let data = (await res.json()) as { error?: string; code?: string };
      if (res.status === 403 && data.code === "REAUTH_REQUIRED") {
        const pwd = window.prompt("Re-enter your admin password to confirm reassigning and deleting this category:");
        if (!pwd) return;
        const reauth = await adminFetch("/api/admin/auth/reauth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pwd })
        });
        if (!reauth.ok) throw new Error("Password verification failed.");
        res = await adminFetch(
          `/api/admin/categories?id=${encodeURIComponent(reassignSource.id)}&reassignTo=${encodeURIComponent(reassignTargetId)}`,
          { method: "DELETE" }
        );
        data = (await res.json()) as { error?: string };
      }
      if (!res.ok) throw new Error(data.error || "Could not reassign and delete category.");
      setToast(`Photos reassigned and "${reassignSource.name}" deleted.`);
      setReassignSource(null);
      setReassignTargetId("");
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete category.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dashboard-content">
      <div className="content-manager-heading">
        <div>
          <p className="eyebrow dark">GALLERY ORGANIZATION</p>
          <h2>Albums &amp; Categories</h2>
          <p>Organize event photos into categories. Categories with photos require reassignment before deletion.</p>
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

      <div className="content-manager-layout">
        <section className="panel content-list-panel">
          <div className="panel-head">
            <div>
              <p>ALL CATEGORIES</p>
              <h3>{categories.length} categories</h3>
            </div>
            <button className="plain-button" type="button" onClick={() => void loadCategories()}>
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="skeleton-list">
              <div className="skeleton-row" />
              <div className="skeleton-row" />
              <div className="skeleton-row" />
            </div>
          ) : categories.length === 0 ? (
            <div className="table-state">No categories yet. Create your first album category on the right.</div>
          ) : (
            <div className="content-records">
              {categories.map((cat) => (
                <article className="content-record" style={{ gridTemplateColumns: "1fr auto" }} key={cat.id}>
                  <div className="content-record-info">
                    <b>{cat.name}</b>
                    <small>
                      /{cat.slug} · {cat.photo_count} {cat.photo_count === 1 ? "photo" : "photos"}
                    </small>
                  </div>
                  <div className="content-record-actions">
                    <button
                      type="button"
                      aria-label={`Edit ${cat.name}`}
                      onClick={() => {
                        setEditingId(cat.id);
                        setName(cat.name);
                        setSlug(cat.slug);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${cat.name}`}
                      onClick={() => void handleDelete(cat)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <form className="panel content-edit-form" onSubmit={handleSubmit}>
          <div className="panel-head">
            <div>
              <p>{editingId ? "EDIT CATEGORY" : "NEW CATEGORY"}</p>
              <h3>{editingId ? "Update category" : "Add category"}</h3>
            </div>
          </div>
          <div className="content-form-fields">
            <label>
              Category name
              <input
                required
                maxLength={80}
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!editingId) setSlug(makeSlug(val));
                }}
              />
            </label>
            <label>
              URL slug
              <input
                required
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                maxLength={100}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </label>
          </div>
          <div className="content-form-actions">
            <button className="button navy" type="submit" disabled={busy}>
              <FolderPlus size={15} /> {busy ? "Saving..." : editingId ? "Save changes" : "Create category"}
            </button>
            {editingId && (
              <button className="plain-button" type="button" onClick={resetForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {reassignSource && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassign-title"
          onClick={() => setReassignSource(null)}
        >
          <form className="admin-modal" onClick={(e) => e.stopPropagation()} onSubmit={confirmReassignAndDelete}>
            <div className="admin-modal-head">
              <h3 id="reassign-title">Reassign photos before deleting</h3>
              <button type="button" onClick={() => setReassignSource(null)} aria-label="Close dialog">
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: "#555", lineHeight: 1.6 }}>
              Category <strong>{reassignSource.name}</strong> currently contains{" "}
              <strong>{reassignSource.photo_count}</strong> photo(s). Choose a destination category to move them to:
            </p>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, margin: "16px 0", fontSize: 11 }}>
              Move photos to
              <select
                value={reassignTargetId}
                onChange={(e) => setReassignTargetId(e.target.value)}
                required
                style={{ padding: 10, border: "1px solid #d1d5db" }}
              >
                {categories
                  .filter((c) => c.id !== reassignSource.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.photo_count} photos)
                    </option>
                  ))}
              </select>
            </label>
            <div className="admin-modal-actions">
              <button className="plain-button" type="button" onClick={() => setReassignSource(null)}>
                Cancel
              </button>
              <button className="button navy" type="submit" disabled={busy}>
                {busy ? "Reassigning..." : "Reassign & Delete"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

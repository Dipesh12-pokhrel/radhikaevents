"use client";

import { FormEvent, useEffect, useState } from "react";
import { ContentItem, ContentSection } from "@/lib/content";

type Draft = {
  title: string;
  slug: string;
  summary: string;
  description: string;
  image_url: string;
  category: string;
  event_date: string;
  event_time: string;
  venue: string;
  published: boolean;
  sort_order: number;
};

const sectionTitles: Record<ContentSection, string> = {
  homepage: "Homepage content",
  about: "About Us content",
  services: "Services",
  gallery: "Gallery",
  events: "Events",
  partners: "Partners & clients",
  testimonials: "Testimonials"
};

function emptyDraft(): Draft {
  return { title: "", slug: "", summary: "", description: "", image_url: "", category: "", event_date: "", event_time: "", venue: "", published: false, sort_order: 0 };
}

function draftFromItem(item: ContentItem): Draft {
  return {
    title: item.title,
    slug: item.slug,
    summary: item.summary ?? "",
    description: item.description ?? "",
    image_url: item.image_url ?? "",
    category: item.category ?? "",
    event_date: item.event_date ?? "",
    event_time: item.event_time ?? "",
    venue: item.venue ?? "",
    published: item.published,
    sort_order: item.sort_order
  };
}

function makeSlug(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function ContentManager({ section }: { section: ContentSection }) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadItems() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/content?section=${section}`);
      const result = await response.json() as { items?: ContentItem[]; error?: string };
      if (!response.ok) throw new Error(result.error || "Content could not be loaded.");
      setItems(result.items ?? []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Content could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadItems();
  }, [section]);

  function resetForm() {
    setDraft(emptyDraft());
    setEditingId(null);
    setError("");
    setNotice("");
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/content?section=${section}`, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({ ...draft, id: editingId })
      });
      const result = await response.json() as { item?: ContentItem; error?: string };
      if (!response.ok || !result.item) throw new Error(result.error || "Content could not be saved.");
      const saveMessage = editingId ? "Changes saved." : "Content created.";
      resetForm();
      setNotice(saveMessage);
      await loadItems();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Content could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item: ContentItem) {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/content?section=${section}&id=${item.id}`, {
        method: "DELETE",
        headers: { "X-Requested-With": "fetch" }
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Content could not be deleted.");
      const wasEditing = editingId === item.id;
      if (wasEditing) resetForm();
      setNotice("Content deleted.");
      await loadItems();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Content could not be deleted.");
    }
  }

  return <div className="dashboard-content">
    <div className="content-manager-heading"><div><p className="eyebrow dark">WEBSITE CMS</p><h2>{sectionTitles[section]}</h2><p>Create and publish content that appears on the public website.</p></div><button className="button gold" type="button" onClick={resetForm}>+ Add entry</button></div>
    {(error || notice) && <p className={error ? "form-error" : "form-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}
    <div className="content-manager-layout">
      <section className="panel content-list-panel">
        <div className="panel-head"><div><p>CONTENT RECORDS</p><h3>{items.length} entries</h3></div><button className="plain-button" type="button" onClick={() => void loadItems()}>Refresh</button></div>
        {loading ? <p className="table-state">Loading content…</p> : items.length === 0 ? <p className="table-state">No content has been added yet.</p> :
          <div className="content-records">{items.map((item) => <article className="content-record" key={item.id}>
            {item.image_url ? <img src={item.image_url} alt="" /> : <div className="content-record-placeholder">R</div>}
            <div className="content-record-info"><b>{item.title}</b><small>{item.category || item.slug}</small><span className={item.published ? "published-state" : "draft-state"}>{item.published ? "Published" : "Draft"}</span></div>
            <div className="content-record-actions"><button type="button" onClick={() => { setEditingId(item.id); setDraft(draftFromItem(item)); setError(""); setNotice(""); }}>Edit</button><button type="button" onClick={() => void deleteItem(item)}>Delete</button></div>
          </article>)}</div>}
      </section>
      <form className="panel content-edit-form" onSubmit={saveItem}>
        <div className="panel-head"><div><p>{editingId ? "EDIT ENTRY" : "NEW ENTRY"}</p><h3>{editingId ? "Update content" : "Add content"}</h3></div></div>
        <div className="content-form-fields">
          <label>Title<input required maxLength={160} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value, slug: editingId ? current.slug : makeSlug(event.target.value) }))} /></label>
          <label>URL slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={180} value={draft.slug} onChange={(event) => setDraft((current) => ({ ...current, slug: event.target.value }))} /></label>
          <label>Category<input maxLength={100} value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value }))} /></label>
          <label>Short description<textarea maxLength={500} rows={3} value={draft.summary} onChange={(event) => setDraft((current) => ({ ...current, summary: event.target.value }))} /></label>
          <label>Full description<textarea maxLength={10000} rows={5} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></label>
          <label>Image URL<input type="url" maxLength={2048} value={draft.image_url} onChange={(event) => setDraft((current) => ({ ...current, image_url: event.target.value }))} /></label>
          {section === "events" && <>
            <div className="field-row"><label>Event date<input type="date" value={draft.event_date} onChange={(event) => setDraft((current) => ({ ...current, event_date: event.target.value }))} /></label><label>Event time<input maxLength={50} value={draft.event_time} onChange={(event) => setDraft((current) => ({ ...current, event_time: event.target.value }))} /></label></div>
            <label>Venue<input maxLength={250} value={draft.venue} onChange={(event) => setDraft((current) => ({ ...current, venue: event.target.value }))} /></label>
          </>}
          <label>Display order<input type="number" min={0} max={100000} value={draft.sort_order} onChange={(event) => setDraft((current) => ({ ...current, sort_order: Number(event.target.value) }))} /></label>
          <label className="publish-toggle"><input type="checkbox" checked={draft.published} onChange={(event) => setDraft((current) => ({ ...current, published: event.target.checked }))} /> Publish on website</label>
        </div>
        <div className="content-form-actions"><button className="button navy" type="submit" disabled={saving}>{saving ? "Saving..." : editingId ? "Save changes" : "Create entry"}</button>{editingId && <button className="plain-button" type="button" onClick={resetForm}>Cancel</button>}</div>
      </form>
    </div>
  </div>;
}

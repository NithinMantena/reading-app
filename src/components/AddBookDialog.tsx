// "Add a book": the book form (with the Open Library lookup) in a dialog. Used by the Library
// and, with the status fixed to "Want to read" and a place to put it, by the Wishlist.
import { useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type { Book } from "../lib/types";
import { useAuth } from "../auth/AuthProvider";
import { useToast } from "./Toast";
import { Modal } from "./ui";
import { BookForm, bookFormProblem, fromBook, toPayload, type BookFormValues } from "./BookForm";

export type AddedBook = Book & { existing?: boolean };

export function AddBookDialog({ open, onClose, onAdded, title = "Add a book", wishlist = false, children }: {
  open: boolean;
  onClose: () => void;
  /** Called with the new (or already existing) book once it is saved; the dialog then closes. */
  onAdded: (book: AddedBook) => void | Promise<void>;
  title?: string;
  /** Status fixed to "Want to read". */
  wishlist?: boolean;
  /** Extra fields after title and authors (the Wishlist's "Put it at"). */
  children?: ReactNode;
}) {
  const { settings } = useAuth();
  const toast = useToast();
  const blank = () => fromBook(wishlist ? { library_status: "want_to_read" } : null);
  const [form, setForm] = useState<BookFormValues>(blank);
  const [saving, setSaving] = useState(false);
  // Enter in a field submits the form even while the button is disabled, so guard here too:
  // a second submit while the first is on its way would add the book twice.
  const submitting = useRef(false);

  const submit = async () => {
    if (submitting.current) return;
    const values = wishlist ? { ...form, library_status: "want_to_read" as const } : form;
    const problem = bookFormProblem(values);
    if (problem) return toast.fail(new Error(problem));
    submitting.current = true;
    setSaving(true);
    try {
      const res = await api.books.create(toPayload(values, "create", settings?.time_zone));
      setForm(blank());
      onClose();
      await onAdded(res);
    } catch (e) {
      toast.fail(e);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={saving} onClick={() => void submit()}>{saving ? "Saving…" : "Add book"}</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <BookForm values={form} onChange={setForm} mode="create" timeZone={settings?.time_zone} lockStatus={wishlist} extra={children} />
        <button type="submit" className="sr-only">Save</button>
      </form>
    </Modal>
  );
}

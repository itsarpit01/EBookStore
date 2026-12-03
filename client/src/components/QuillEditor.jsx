import { useEffect, useRef } from "react";
import Quill from "quill";
import "quill/dist/quill.snow.css";
import api, { SERVER_URL } from "../api/axios";
import { useToast } from "../context/ToastContext";

export default function QuillEditor({ value, onChange, placeholder = "Start writing your chapter..." }) {
  const containerRef = useRef(null);
  const quillRef = useRef(null);
  const isUpdatingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const toast = useToast();

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current) return;

    // Reset container and create editor element
    const editorDiv = document.createElement("div");
    containerRef.current.innerHTML = "";
    containerRef.current.appendChild(editorDiv);

    const quill = new Quill(editorDiv, {
      theme: "snow",
      placeholder,
      modules: {
        toolbar: {
          container: [
            [{ header: [1, 2, 3, false] }],
            ["bold", "italic", "underline", "strike"],
            [{ color: [] }, { background: [] }],
            [{ list: "ordered" }, { list: "bullet" }],
            ["blockquote", "code-block"],
            [{ align: [] }],
            ["link", "image", "video", "clean"],
          ],
          handlers: {
            image: () => {
              const input = document.createElement("input");
              input.setAttribute("type", "file");
              input.setAttribute("accept", "image/png, image/jpeg, image/jpg, image/webp");
              input.click();

              input.onchange = async () => {
                const file = input.files?.[0];
                if (!file) return;

                if (file.size > 2 * 1024 * 1024) {
                  toast.error("Image size must be under 2MB.");
                  return;
                }

                const formData = new FormData();
                formData.append("image", file);

                try {
                  toast.info("Uploading image into chapter...");
                  const res = await api.post("/editor/upload-image", formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                  });
                  const fullUrl = `${SERVER_URL}${res.data.url}`;
                  const range = quill.getSelection(true);
                  const insertAt = range ? range.index : quill.getLength();
                  quill.insertEmbed(insertAt, "image", fullUrl, "user");
                  quill.setSelection(insertAt + 1, 0, "user");
                } catch (err) {
                  toast.error(err.response?.data?.message || "Failed to insert image");
                }
              };
            },
          },
        },
      },
    });

    quillRef.current = quill;

    if (value) {
      quill.root.innerHTML = value;
    }

    quill.on("text-change", () => {
      if (isUpdatingRef.current) return;
      const html = quill.root.innerHTML;
      onChangeRef.current(html === "<p><br></p>" ? "" : html);
    });

    return () => {
      quillRef.current = null;
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };
  }, []);

    // Update editor if chapter changes externally
  useEffect(() => {
    if (!quillRef.current) return;
    const currentHtml =
      quillRef.current.root.innerHTML === "<p><br></p>" ? "" : quillRef.current.root.innerHTML;
    if ((value || "") !== currentHtml) {
      isUpdatingRef.current = true;
      quillRef.current.root.innerHTML = value || "";
      isUpdatingRef.current = false;
    }
  }, [value]);

  return (
    <div
      ref={containerRef}
      className="quill-editor-wrapper"
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: "450px",
        background: "var(--surface)",
        borderRadius: "12px",
        overflow: "hidden",
        border: "1px solid var(--border)",
      }}
    />
  );
}
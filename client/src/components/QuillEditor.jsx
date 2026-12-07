import { useEffect, useRef, useState } from "react";
import Quill from "quill";
import "quill/dist/quill.snow.css";
import api, { SERVER_URL } from "../api/axios";
import { useToast } from "../context/ToastContext";

const IMAGE_SIZES = [
  { label: "Small (25%)", value: "25%" },
  { label: "Medium (50%)", value: "50%" },
  { label: "Large (75%)", value: "75%" },
  { label: "Full (100%)", value: "100%" },
];

const IMAGE_ALIGNS = [
  { label: "Left", value: false },
  { label: "Center", value: "center" },
  { label: "Right", value: "right" },
];

export default function QuillEditor({ value, onChange, placeholder = "Start writing your chapter..." }) {
  const containerRef = useRef(null);
  const quillRef = useRef(null);
  const isUpdatingRef = useRef(false);
  const savedRangeRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const toast = useToast();

  // Selected image state for author-controlled resize & alignment
  const [selectedImg, setSelectedImg] = useState(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const uploadAndInsertImage = async (quill, file, targetSelection) => {
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      toast.error("Only JPEG, PNG, or WEBP images are allowed.");
      return;
    }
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

      const docEnd = Math.max(0, quill.getLength() - 1);
      const insertAt =
        targetSelection && typeof targetSelection.index === "number"
          ? Math.min(targetSelection.index, docEnd)
          : docEnd;

      quill.insertEmbed(insertAt, "image", fullUrl, "user");
      // Default to balanced Medium (50%) width; author can resize/align anytime by clicking image
      quill.formatText(insertAt, 1, "width", "50%", "user");
      quill.setSelection(insertAt + 1, 0, "user");
      savedRangeRef.current = { index: insertAt + 1, length: 0 };
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to insert image");
    }
  };

  useEffect(() => {
    if (!containerRef.current) return;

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
              // Capture cursor position BEFORE native file picker steals focus
              const currentSelection = quill.getSelection() || savedRangeRef.current;

              const input = document.createElement("input");
              input.setAttribute("type", "file");
              input.setAttribute("accept", "image/png, image/jpeg, image/jpg, image/webp");
              input.click();

              input.onchange = async () => {
                const file = input.files?.[0];
                if (file) {
                  await uploadAndInsertImage(quill, file, currentSelection);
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

    // Track latest cursor position so inserts never jump to top
    const handleSelectionChange = (range) => {
      if (range) {
        savedRangeRef.current = range;
      }
    };
    quill.on("selection-change", handleSelectionChange);

    // Handle Ctrl+V paste of image files (upload to /uploads/books instead of raw base64)
    const handlePaste = async (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imageItem = items.find((item) => item.type.startsWith("image/"));
      if (!imageItem) return;

      const file = imageItem.getAsFile();
      if (!file) return;

      e.preventDefault();
      const targetRange = quill.getSelection() || savedRangeRef.current;
      await uploadAndInsertImage(quill, file, targetRange);
    };

    // Handle drag-and-drop image files at cursor/end
    const handleDrop = async (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      const imageFile = files.find((f) => f.type.startsWith("image/"));
      if (!imageFile) return;

      e.preventDefault();
      const targetRange = quill.getSelection() || savedRangeRef.current;
      await uploadAndInsertImage(quill, imageFile, targetRange);
    };

    // Click any image inside editor to show Size & Alignment toolbar
    const handleRootClick = (e) => {
      const img = e.target.closest("img");
      if (!img) {
        setSelectedImg(null);
        return;
      }
      const blot = Quill.find(img);
      if (!blot) {
        setSelectedImg(null);
        return;
      }
      const index = quill.getIndex(blot);
      const lineFormats = quill.getFormat(index, 1);
      setSelectedImg({
        index,
        width: img.getAttribute("width") || "100%",
        align: lineFormats.align || false,
      });
    };

    quill.root.addEventListener("paste", handlePaste);
    quill.root.addEventListener("drop", handleDrop);
    quill.root.addEventListener("click", handleRootClick);

    quill.on("text-change", () => {
      if (isUpdatingRef.current) return;
      const html = quill.root.innerHTML;
      onChangeRef.current(html === "<p><br></p>" ? "" : html);
    });

    return () => {
      quill.off("selection-change", handleSelectionChange);
      quill.root.removeEventListener("paste", handlePaste);
      quill.root.removeEventListener("drop", handleDrop);
      quill.root.removeEventListener("click", handleRootClick);
      quillRef.current = null;
      setSelectedImg(null);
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
      setSelectedImg(null);
    }
  }, [value]);

  const applyImageWidth = (widthVal) => {
    const quill = quillRef.current;
    if (!quill || !selectedImg) return;
    quill.formatText(selectedImg.index, 1, "width", widthVal, "user");
    setSelectedImg((prev) => (prev ? { ...prev, width: widthVal } : null));
  };

  const applyImageAlign = (alignVal) => {
    const quill = quillRef.current;
    if (!quill || !selectedImg) return;
    quill.formatLine(selectedImg.index, 1, "align", alignVal, "user");
    setSelectedImg((prev) => (prev ? { ...prev, align: alignVal } : null));
  };

  const removeSelectedImage = () => {
    const quill = quillRef.current;
    if (!quill || !selectedImg) return;
    quill.deleteText(selectedImg.index, 1, "user");
    setSelectedImg(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 8 }}>
      {selectedImg && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            padding: "8px 12px",
            borderRadius: 10,
            background: "var(--soft)",
            border: "1px solid var(--primary)",
            fontSize: "0.78rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ color: "var(--text)", marginRight: 4 }}>Image Size:</strong>
            {IMAGE_SIZES.map((s) => {
              const active = selectedImg.width === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => applyImageWidth(s.value)}
                  style={{
                    padding: "3px 9px",
                    borderRadius: 6,
                    border: active ? "1px solid var(--primary)" : "1px solid var(--border)",
                    background: active ? "var(--primary)" : "var(--surface)",
                    color: active ? "#ffffff" : "var(--text)",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ color: "var(--text)", marginRight: 4 }}>Position:</strong>
            {IMAGE_ALIGNS.map((a) => {
              const active = selectedImg.align === a.value;
              return (
                <button
                  key={String(a.value)}
                  type="button"
                  onClick={() => applyImageAlign(a.value)}
                  style={{
                    padding: "3px 9px",
                    borderRadius: 6,
                    border: active ? "1px solid var(--primary)" : "1px solid var(--border)",
                    background: active ? "var(--primary)" : "var(--surface)",
                    color: active ? "#ffffff" : "var(--text)",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {a.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={removeSelectedImage}
              style={{
                marginLeft: 6,
                padding: "3px 9px",
                borderRadius: 6,
                border: "1px solid var(--danger)",
                background: "var(--danger-bg)",
                color: "var(--danger)",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Remove
            </button>
          </div>
        </div>
      )}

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
    </div>
  );
}
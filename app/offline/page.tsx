export default function OfflinePage() {
  return (
    <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#f4f8ff", color: "#16345f", fontFamily: "Arial, sans-serif", textAlign: "center" }}>
      <section style={{ maxWidth: 420, padding: 32, borderRadius: 24, background: "#fff", boxShadow: "0 12px 40px rgba(20,85,184,.10)" }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>📡</div>
        <h1 style={{ margin: "0 0 12px", color: "#1455b8" }}>أنت غير متصل بالإنترنت</h1>
        <p style={{ lineHeight: 1.9, margin: 0 }}>يمكنك العودة إلى المزرعة عند توفر الاتصال. إدخال القراءات دون إنترنت يحتاج أن تكون صفحة التشغيل قد تم تحميلها مسبقًا وأن تكون ميزة الحفظ المحلي متاحة.</p>
        <button onClick={() => window.location.reload()} style={{ marginTop: 22, border: 0, borderRadius: 12, padding: "12px 22px", background: "#1455b8", color: "#fff", fontWeight: 700 }}>إعادة المحاولة</button>
      </section>
    </main>
  );
}

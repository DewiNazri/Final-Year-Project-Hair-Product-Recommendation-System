console.log("trend-products.js loaded");

document.addEventListener("DOMContentLoaded", async () => {
  const row = document.getElementById("trendProductsRow");
  const loading = document.getElementById("trendLoading");
  const empty = document.getElementById("trendEmpty");
  if (!row) return;

  loading?.classList.remove("d-none");
  empty?.classList.add("d-none");

  const sb = window._supabase;
  if (!sb) {
    console.error("Supabase client not found. Make sure auth.js loads before trend-products.js");
    loading?.classList.add("d-none");
    empty?.classList.remove("d-none");
    return;
  }

  const productModalEl = document.getElementById("productDetailModal");
  const productModal = productModalEl ? new bootstrap.Modal(productModalEl) : null;

  try {
    const days = 30;
    const since = new Date();
    since.setDate(since.getDate() - days);

    // 1. Fetch recent recommendations
    let { data: recRows, error: recErr } = await sb
      .from("recommendation")
      .select("product_id, created_at")
      .gte("created_at", since.toISOString())
      .limit(5000);

    // If no recent rows or error, try all-time recommendations
    if (!recRows || recRows.length === 0) {
      const allTime = await sb
        .from("recommendation")
        .select("product_id")
        .limit(5000);
      recRows = allTime.data || [];
    }

    const counts = new Map();
    for (const r of recRows) {
      if (!r.product_id) continue;
      counts.set(r.product_id, (counts.get(r.product_id) || 0) + 1);
    }

    let topIds = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3) // show top 3 cards nicely on desktop grid
      .map(([product_id]) => product_id);

    let ordered = [];

    // 2. If recommendations exist, load those products
    if (topIds.length > 0) {
      const { data: products } = await sb
        .from("products")
        .select(`
          product_id,
          product_name,
          product_type,
          price,
          image_url,
          rating,
          reviews,
          ingredients,
          brand:brand_id ( brand_name )
        `)
        .in("product_id", topIds);

      const productMap = new Map((products || []).map(p => [p.product_id, p]));
      ordered = topIds.map(id => productMap.get(id)).filter(Boolean);
    }

    // 3. Fallback: If no recommendations in DB yet, show top rated products
    if (ordered.length === 0) {
      const { data: fallbackProducts } = await sb
        .from("products")
        .select(`
          product_id,
          product_name,
          product_type,
          price,
          image_url,
          rating,
          reviews,
          ingredients,
          brand:brand_id ( brand_name )
        `)
        .order("rating", { ascending: false })
        .limit(3);

      ordered = fallbackProducts || [];
    }

    if (ordered.length === 0) {
      loading?.classList.add("d-none");
      empty?.classList.remove("d-none");
      return;
    }

    row.innerHTML = "";

    for (let i = 0; i < ordered.length; i++) {
      const p = ordered[i];
      const recCount = counts.get(p.product_id) || 0;

      const name = p.product_name || "Hair Product";
      const type = p.product_type || "Recommended";
      const brandName = p.brand?.brand_name ? p.brand.brand_name : "";
      const img = p.image_url || "img/product-3.png";
      const price = (p.price !== null && p.price !== undefined)
        ? `RM${Number(p.price).toFixed(2)}`
        : "";

      const delay = 0.1 + i * 0.2;

      row.insertAdjacentHTML("beforeend", `
        <div class="col-lg-4 col-md-6 wow fadeInUp" data-wow-delay="${delay}s">
          <div class="product-item rounded h-100">
            <div class="product-item-inner border rounded h-100 d-flex flex-column">

              <div class="product-item-inner-item position-relative">
                <img src="${img}" class="img-fluid w-100 rounded-top" alt="${name}" style="height: 250px; object-fit: contain; padding: 15px;" />

                <span class="badge bg-secondary position-absolute top-0 start-0 m-2">
                  Trending
                </span>

                <div class="product-details">
                  <a href="#" class="btn-view" data-id="${p.product_id}">
                    <i class="fa fa-eye fa-1x"></i>
                  </a>
                </div>
              </div>

              <div class="text-center rounded-bottom p-4 flex-grow-1 d-flex flex-column justify-content-between">
                <div>
                  <span class="text-muted small">${type}</span>
                  <h6 class="mt-2 text-truncate" title="${name}">${name}</h6>
                  <small class="text-muted d-block mb-2">
                    ${brandName ? `${brandName}` : ""} ${recCount > 0 ? `• ${recCount} recommendations` : (p.rating ? `• ★ ${p.rating}` : "")}
                  </small>
                </div>

                ${price ? `<span class="text-primary fs-5 fw-bold">${price}</span>` : ``}
              </div>

            </div>
          </div>
        </div>
      `);
    }

    loading?.classList.add("d-none");

    // Modal click handler
    document.addEventListener("click", async (e) => {
      const btn = e.target.closest(".btn-view");
      if (!btn) return;
      e.preventDefault();

      if (!productModal) return;

      const productId = btn.dataset.id;
      const { data, error } = await sb
        .from("products")
        .select("*")
        .eq("product_id", productId)
        .single();

      if (error) return console.error(error);

      document.querySelector("#productDetailModal img").src = data.image_url || "img/product-4.png";
      document.querySelector("#productDetailModal h4").textContent = data.product_name || "";
      document.querySelector("#productDetailModal .fs-4").textContent =
        `RM${Number(data.price || 0).toFixed(2)}`;

      document.getElementById("modalRatingBadge").textContent =
        data.rating ? `Rating: ${Number(data.rating).toFixed(1)}` : "Rating: -";

      document.getElementById("modalReviews").textContent =
        data.reviews ? `Reviews: ${data.reviews}` : "Reviews: No reviews";

      document.querySelector("#productDetailModal p").textContent =
        data.ingredients || "No information";

      productModal.show();
    });

  } catch (err) {
    console.error("Trend load error:", err);
    loading?.classList.add("d-none");
    empty?.classList.remove("d-none");
  }
});
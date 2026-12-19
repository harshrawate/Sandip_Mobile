import { Link } from "react-router-dom";
import { useShopProfile } from "../shopProfile";

export function Hero() {
  const shop = useShopProfile();
  return (
    <section aria-label="Welcome" className="bg-brand-700 text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-10 md:py-16 lg:py-20">
        <h1 className="text-2xl font-bold sm:text-3xl md:text-5xl">Welcome to {shop.name}</h1>
        <p className="mt-3 max-w-xl text-base text-brand-50 md:text-lg">
          Mobiles, accessories &amp; home appliances — see them in person
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/shop" className="tap rounded-xl bg-white px-6 font-semibold text-brand-800 hover:bg-brand-50">
            Shop now
          </Link>
          <Link
            to="/contact"
            className="tap rounded-xl border border-white px-6 font-semibold text-white hover:bg-brand-800"
          >
            Book shop visit
          </Link>
        </div>
      </div>
    </section>
  );
}

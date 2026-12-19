import { Link } from "react-router-dom";
import { ABOUT_TEXT, SHOP_NAME } from "../shopConfig";

export function About() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">About {SHOP_NAME}</h1>
      <p>{ABOUT_TEXT}</p>
      <section className="card">
        <h2 className="mb-1 font-bold">What we sell</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Mobiles</li>
          <li>Accessories</li>
          <li>Home appliances</li>
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-1 font-bold">Why visit us</h2>
        <p>See the products in person, try them in your hand, and get help from our team before you buy.</p>
      </section>
      <div className="flex flex-wrap gap-2">
        <Link to="/shop" className="btn-primary">Browse the shop</Link>
        <Link to="/contact" className="tap rounded-xl border border-brand-600 px-4 font-medium text-brand-700">Contact us</Link>
      </div>
    </div>
  );
}

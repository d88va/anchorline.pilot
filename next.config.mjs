/** @type {import('next').NextConfig} */
const nextConfig = {
  // imapflow and nodemailer use Node-only modules
  serverExternalPackages: ["imapflow", "nodemailer"],
};
export default nextConfig;

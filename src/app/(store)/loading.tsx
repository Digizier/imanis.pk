export default function StoreLoading() {
  return (
    <div className="min-h-[85vh] w-full bg-white flex flex-col items-center justify-center px-4 py-16">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-pink-100 border-t-[#a63b7e] animate-spin" />
        <p className="text-xs font-bold tracking-widest uppercase text-gray-400">
          Loading Imani&apos;s Collection...
        </p>
      </div>
    </div>
  );
}

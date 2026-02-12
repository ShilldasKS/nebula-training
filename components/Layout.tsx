
import React from 'react';
import { COMPANY_NAME } from '../constants';

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 flex flex-col items-center py-8 px-4">
      <header className="mb-8 text-center">
        <div className="flex items-center justify-center space-x-3 mb-2">
          <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-2xl shadow-lg shadow-indigo-200">
            N
          </div>
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">
            {COMPANY_NAME}
          </h1>
        </div>
        <p className="text-slate-500 font-medium italic">Empowering Next-Gen Creators</p>
      </header>
      
      <main className="w-full max-w-2xl bg-white rounded-3xl shadow-xl shadow-indigo-100 overflow-hidden border border-slate-100">
        {children}
      </main>
      
      <footer className="mt-8 text-slate-400 text-sm">
        &copy; {new Date().getFullYear()} {COMPANY_NAME}. All rights reserved.
      </footer>
    </div>
  );
};

export default Layout;

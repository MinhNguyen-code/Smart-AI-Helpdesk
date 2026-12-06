import {createContext,useContext,useLayoutEffect,useState,useEffect} from 'react';
import {Sun,Moon} from 'lucide-react';
const key='sihdesk.theme';
function storedTheme(){try{return localStorage.getItem(key)==='dark'?'dark':'light';}catch{return'light';}}
const Context=createContext({theme:'light',toggleTheme:()=>{}});
export const useTheme=()=>useContext(Context);
export function ThemeProvider({children}){
 const [theme,setTheme]=useState(storedTheme);
 useLayoutEffect(()=>{document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;try{localStorage.setItem(key,theme);}catch{}},[theme]);
 useEffect(()=>{const update=event=>{if(event.key===key)setTheme(event.newValue==='dark'?'dark':'light');};window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update);},[]);
 return <Context.Provider value={{theme,toggleTheme:()=>setTheme(value=>value==='dark'?'light':'dark')}}>{children}</Context.Provider>;
}
export function ThemeToggle({className=''}){const {theme,toggleTheme}=useTheme();return <button type="button" className={`theme-toggle icon-button ${className}`} aria-label={theme==='dark'?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối'} aria-pressed={theme==='dark'} title={theme==='dark'?'Giao diện sáng':'Giao diện tối'} onClick={toggleTheme}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>;}

import { Link, useNavigate } from 'react-router-dom'
import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { LogOut, Video, History, User } from 'lucide-react'

export default function Layout({ children }) {
    const [user, setUser] = useState(null)
    const navigate = useNavigate()

    const [isAdmin, setIsAdmin] = useState(false)

    // Wrap in useCallback to stabilize the function reference
    // This prevents the useEffect from re-triggering infinitely if checkAdmin is in dependencies (though it wasn't before, the loop was likely state updates triggering re-renders)
    // Actually, the previous loop was likely:
    // 1. checkAdmin updates state (setIsAdmin) -> Re-render
    // 2. useEffect runs again? No, dependencies were []. 
    // Wait, the loop in logs was "GET /profiles".
    // If the component re-renders, the useEffect with [] should NOT run again.
    // UNLESS... the Auth State Change listener was firing repeatedly?
    // OR... the parent component was unmounting/remounting Layout?
    // Regardless, let's make this robust.

    const checkAdmin = useCallback(async (userId) => {
        if (!userId) return
        const { data, error } = await supabase.from('profiles').select('is_admin').eq('id', userId).single()
        if (data?.is_admin) {
            setIsAdmin(true)
        }
    }, [])

    useEffect(() => {
        // Initial Session Check
        supabase.auth.getSession().then(({ data, error }) => {
            if (error) console.error("Session Error:", error)
            const session = data?.session ?? null
            setUser(session?.user ?? null)
            if (session?.user?.id) {
                checkAdmin(session.user.id)
            }
        })

        // Auth Listener
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            const currentUser = session?.user ?? null
            setUser(currentUser)

            if (currentUser?.id) {
                checkAdmin(currentUser.id)
            } else {
                setIsAdmin(false)
            }
        })

        return () => subscription.unsubscribe()
    }, [checkAdmin])

    const handleLogout = async () => {
        await supabase.auth.signOut()
        navigate('/auth')
    }

    return (
        <div className="min-h-screen flex flex-col">
            <header className="border-b border-border bg-bg-secondary p-4">
                <div className="container flex items-center justify-between">
                    <Link to="/" className="text-2xl font-bold flex items-center gap-2 text-white hover:no-underline">
                        <Video className="w-8 h-8 text-accent" />
                        <span>AI VideoGen</span>
                    </Link>

                    <nav className="flex items-center gap-4">
                        {user ? (
                            <>
                                {isAdmin && (
                                    <Link to="/admin" className="btn btn-primary text-xs">
                                        Admin Dashboard
                                    </Link>
                                )}
                                <Link to="/" className="btn btn-secondary flex items-center gap-2">
                                    Generate
                                </Link>
                                <Link to="/history" className="btn btn-secondary flex items-center gap-2">
                                    <History className="w-4 h-4" /> History
                                </Link>
                                <button onClick={handleLogout} className="btn btn-secondary text-danger border-danger">
                                    <LogOut className="w-4 h-4" />
                                </button>
                            </>
                        ) : (
                            <Link to="/auth" className="btn btn-primary">Sign In</Link>
                        )}
                    </nav>
                </div>
            </header>

            <main className="flex-1 container py-8">
                {children}
            </main>

            <footer className="border-t border-border p-4 text-center text-text-secondary">
                <div className="container">
                    &copy; {new Date().getFullYear()} AI VideoGen. Powered by Grsai.ai
                </div>
            </footer>
        </div>
    )
}

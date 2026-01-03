import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Users, UserPlus, Check, X, Shield, ShieldOff, Trash2, Key, Coins, Clock } from 'lucide-react'
import AdminUserDetail from './AdminUserDetail'

export default function AdminDashboard() {
    const [users, setUsers] = useState([])
    const [loading, setLoading] = useState(true)
    const [isAdmin, setIsAdmin] = useState(false)

    // Create User Form State
    const [newUserEmail, setNewUserEmail] = useState('')
    const [newUserPassword, setNewUserPassword] = useState('')
    const [creatingUser, setCreatingUser] = useState(false)
    const [selectedUser, setSelectedUser] = useState(null)

    useEffect(() => {
        checkAdmin()
    }, [])

    const checkAdmin = async () => {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return

        const { data: profile } = await supabase
            .from('profiles')
            .select('is_admin')
            .eq('id', user.id)
            .single()

        if (profile?.is_admin) {
            setIsAdmin(true)
            fetchUsers()
        } else {
            setLoading(false)
        }
    }

    const fetchUsers = async () => {
        const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .order('created_at', { ascending: false })

        if (data) setUsers(data)
        setLoading(false)
    }

    const toggleGenerate = async (userId, currentValue) => {
        const { error } = await supabase
            .from('profiles')
            .update({ can_generate: !currentValue })
            .eq('id', userId)

        if (!error) {
            setUsers(users.map(u => u.id === userId ? { ...u, can_generate: !currentValue } : u))
        }
    }

    const handleResetPassword = async (userId, userEmail) => {
        const newPassword = prompt(`Enter new password for ${userEmail}:`)
        if (!newPassword) return

        if (newPassword.length < 6) {
            alert("Password must be at least 6 characters.")
            return
        }

        try {
            const { error } = await supabase.rpc('reset_password_by_admin', {
                target_user_id: userId,
                new_password: newPassword
            })

            if (error) throw error
            alert("Password updated successfully.")
        } catch (err) {
            console.error("Error resetting password:", err)
            alert("Failed to reset password: " + err.message)
        }
    }

    const handleAddCredits = async (userId, userEmail) => {
        const amountStr = prompt(`Enter credits to add for ${userEmail} (e.g. 50):`)
        if (!amountStr) return

        const amount = parseInt(amountStr)
        if (isNaN(amount) || amount <= 0) {
            alert("Please enter a valid positive number.")
            return
        }

        try {
            const { error } = await supabase.rpc('add_credits_by_admin', {
                target_user_id: userId,
                amount: amount
            })

            if (error) throw error

            alert(`Successfully added ${amount} credits.`)
            fetchUsers()
        } catch (err) {
            console.error("Error adding credits:", err)
            alert("Failed to add credits: " + err.message)
        }
    }

    const handleDeleteUser = async (userId, userEmail) => {
        if (!confirm(`Are you sure you want to PERMANENTLY DELETE user ${userEmail}? This action cannot be undone.`)) return

        try {
            const { error } = await supabase.rpc('delete_user_by_admin', {
                target_user_id: userId
            })

            if (error) throw error

            alert("User deleted successfully.")
            fetchUsers()
        } catch (err) {
            console.error("Error deleting user:", err)
            alert("Failed to delete user: " + err.message)
        }
    }

    const handleCreateUser = async (e) => {
        e.preventDefault()
        setCreatingUser(true)

        try {
            const { data, error } = await supabase.rpc('create_user_by_admin', {
                new_email: newUserEmail,
                new_password: newUserPassword
            })

            if (error) throw error

            // Success: clear form and refresh list
            setNewUserEmail('')
            setNewUserPassword('')
            alert("User created successfully!")
            fetchUsers()
        } catch (err) {
            console.error("Error creating user:", err)
            alert("Failed to create user: " + err.message)
        } finally {
            setCreatingUser(false)
        }
    }

    if (loading) return <div className="p-8 text-center">Loading...</div>
    if (!isAdmin) return <div className="p-8 text-center text-danger">Access Denied: Admins Only</div>

    return (
        <div className="max-w-4xl mx-auto">
            <h1 className="text-3xl font-bold mb-8 flex items-center gap-2">
                <Shield className="text-accent" /> Admin Dashboard
            </h1>

            {/* User List */}
            <div className="card">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                    <Users size={20} /> User Management
                </h2>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-border text-text-secondary text-sm">
                                <th className="p-3">Email</th>
                                <th className="p-3 text-center">Admin</th>
                                <th className="p-3 text-center">Can Generate</th>
                                <th className="p-3 text-center">Credits</th>
                                <th className="p-3 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map(user => (
                                <tr key={user.id} className="border-b border-border last:border-0 hover:bg-bg-secondary/50">
                                    <td className="p-3">{user.email}</td>
                                    <td className="p-3 text-center">
                                        {user.is_admin ? <Check className="text-success inline" size={16} /> : <span className="text-text-secondary">-</span>}
                                    </td>
                                    <td className="p-3 text-center">
                                        {user.can_generate ? (
                                            <span className="inline-flex items-center gap-1 text-success text-sm bg-success/10 px-2 py-1 rounded">
                                                <Check size={14} /> Yes
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 text-danger text-sm bg-danger/10 px-2 py-1 rounded">
                                                <X size={14} /> No
                                            </span>
                                        )}
                                    </td>
                                    <td className="p-3 text-center font-mono">
                                        {user.credits ?? 0}
                                    </td>
                                    <td className="p-3 text-center">
                                        {!user.is_admin && (
                                            <div className="flex items-center justify-center gap-2">
                                                <button
                                                    onClick={() => setSelectedUser(user)}
                                                    className="btn btn-secondary text-xs py-1 px-2 text-text-primary border-border"
                                                    title="View History"
                                                >
                                                    <Clock size={14} />
                                                </button>
                                                <button
                                                    onClick={() => handleAddCredits(user.id, user.email)}
                                                    className="btn btn-secondary text-xs py-1 px-2 text-warning border-warning"
                                                    title="Add Credits"
                                                >
                                                    <Coins size={14} />
                                                </button>
                                                <button
                                                    onClick={() => toggleGenerate(user.id, user.can_generate)}
                                                    className="btn btn-secondary text-xs py-1 px-2"
                                                    title="Toggle Generation Access"
                                                >
                                                    {user.can_generate ? 'Revoke' : 'Grant'}
                                                </button>
                                                <button
                                                    onClick={() => handleResetPassword(user.id, user.email)}
                                                    className="btn btn-secondary text-xs py-1 px-2 text-accent border-accent"
                                                    title="Reset Password"
                                                >
                                                    <Key size={14} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteUser(user.id, user.email)}
                                                    className="btn btn-secondary text-xs py-1 px-2 text-danger border-danger"
                                                    title="Delete User"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="mt-8 p-6 bg-bg-secondary rounded border border-border">
                <h3 className="font-bold flex items-center gap-2 mb-4"><UserPlus size={16} /> Create New User</h3>

                <form onSubmit={handleCreateUser} className="flex flex-col md:flex-row gap-4 items-end">
                    <div className="flex-1 w-full">
                        <label className="block text-sm text-text-secondary mb-1">Email</label>
                        <input
                            type="email"
                            placeholder="newuser@example.com"
                            value={newUserEmail}
                            onChange={(e) => setNewUserEmail(e.target.value)}
                            className="w-full bg-bg-primary border border-border rounded px-3 py-2 text-text-primary"
                            required
                        />
                    </div>
                    <div className="flex-1 w-full">
                        <label className="block text-sm text-text-secondary mb-1">Password</label>
                        <input
                            type="password"
                            placeholder="Testing123!"
                            value={newUserPassword}
                            onChange={(e) => setNewUserPassword(e.target.value)}
                            className="w-full bg-bg-primary border border-border rounded px-3 py-2 text-text-primary"
                            required
                            minLength={6}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={creatingUser}
                        className="btn btn-primary whitespace-nowrap"
                    >
                        {creatingUser ? 'Creating...' : 'Create User'}
                    </button>
                </form>
                <p className="text-xs text-text-secondary mt-2">
                    New users will be created immediately with default permissions (Can Generate: Yes).
                </p>
            </div>

            {selectedUser && (
                <AdminUserDetail
                    user={selectedUser}
                    onClose={() => setSelectedUser(null)}
                />
            )}
        </div>
    )
}

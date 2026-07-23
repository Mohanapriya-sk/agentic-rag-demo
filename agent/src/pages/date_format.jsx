export default function AgentTable() {

  const formatDate = (dateString) => {
    if (!dateString) return "";

    const d = new Date(dateString);

    const month = String(d.getMonth() + 1).padStart(2, "0");
    const date = String(d.getDate()).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");

    return `${month}:${date}:${year} ${hours}:${minutes}`;
  };

}

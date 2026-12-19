import { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { API_URL, resolveImageUrl } from './api';
import {
  createHotel,
  editHotel,
  removeHotel,
} from './redux/hotelSlice';
import './App.css';

function App() {
  const [showForm, setShowForm] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [editHotelId, setEditHotelId] = useState(null);
  const [selectedHotel, setSelectedHotel] = useState(null);

  const hotels = useSelector((state) => state.hotels.hotels);
  const dispatch = useDispatch();

  const [search, setSearch] = useState('');

  const [hotelName, setHotelName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [image, setImage] = useState('');
  const [location, setLocation] = useState('');

 

  const clearForm = () => {
    setHotelName('');
    setDescription('');
    setPrice('');
    setLatitude('');
    setLongitude('');
    setImage('');
    setLocation('');
    setEditHotelId(null);
  };

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append('image', file);
      const response = await fetch(`${API_URL}/upload`, {
        method: 'POST',
        body: formData,
      });
      if (!response.ok) throw new Error('Could not upload image');
      const data = await response.json();
      setImage(data.imageUrl);
    } catch (error) {
      alert(error.message);
    }
  };

  const handleSaveHotel = async () => {
    if (
      !hotelName ||
      !description ||
      !price ||
      !latitude ||
      !longitude ||
      !location
    ) {
      alert('Please fill all hotel details!');
      return;
    }

    const newHotel = {
      name: hotelName,
      description,
      price,
      latitude,
      longitude,
      image: image || (
        hotelName === 'Ocean Pearl Resort'
          ? '/images/hotel2.jpg.png'
          : hotelName === 'Mountain View Hotel'
          ? '/images/hotel3.png'
          : hotelName === 'Royal Palace Hotel'
          ? '/images/hotel4.png'
          : hotelName === 'Sunrise Beach Resort'
          ? '/images/hotel5.png'
          : hotelName === 'Silver Oak Residency'
          ? '/images/hotel6.png'
          : '/images/hotel1.jpg'
      ),
      location,
    };

    try {
      await dispatch(createHotel(newHotel)).unwrap();
      clearForm();
      setShowForm(false);
    } catch (error) {
      alert(error.message);
    }
  };

  const handleEditHotel = (hotel) => {
    setSelectedHotel(null);
    setEditHotelId(hotel.id);
    setHotelName(hotel.name);
    setDescription(hotel.description);
    setPrice(hotel.price);
    setLatitude(hotel.latitude);
    setLongitude(hotel.longitude);
    setImage(hotel.image);
    setLocation(hotel.location);
    setShowForm(true);
  };

  const handleUpdateHotel = async () => {
    if (
      !hotelName ||
      !description ||
      !price ||
      !latitude ||
      !longitude ||
      !location
    ) {
      alert('Please fill all hotel details!');
      return;
    }

    const updatedHotel = {
      id: editHotelId,
      name: hotelName,
      description,
      price,
      latitude,
      longitude,
      image,
      location,
    };

    try {
      await dispatch(editHotel({ id: editHotelId, data: updatedHotel })).unwrap();
      clearForm();
      setShowForm(false);
    } catch (error) {
      alert(error.message);
    }
  };

  const handleDeleteHotel = async (id) => {
    if (window.confirm('Are you sure you want to delete this hotel?')) {
      try {
        await dispatch(removeHotel(id)).unwrap();
        setSelectedHotel((current) =>
          current?.id === id ? null : current
        );
      } catch (error) {
        alert(error.message);
      }
    }
  };

  const filteredHotels = hotels.filter((hotel) =>
    hotel.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="hotel-app">

      {/* NAVIGATION */}
      <header className="navbar">
        <h1>GrandStay Hotels</h1>

        <div>
          <button onClick={() => setManageMode(!manageMode)}>
            Manage Hotels
          </button>

          {manageMode && (
            <button
              onClick={() => {
                clearForm();
                setShowForm(true);
              }}
            >
              + Add Hotel
            </button>
          )}
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="hero">
        <h2>Find Your Perfect Stay</h2>
        <p>Discover comfortable hotels for your next journey.</p>

        <input
          type="text"
          placeholder="Search hotels by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </section>

      {/* HOTEL LIST AND DETAILS */}
      {!selectedHotel ? (
        <section className="hotel-section">
          <h2>Explore Our Hotels</h2>

          <div className="hotel-list">
            {filteredHotels.length === 0 ? (
              <p>
                {hotels.length === 0
                  ? 'No hotels available. Please add a hotel!'
                  : 'No hotels found for your search.'}
              </p>
            ) : (
              filteredHotels.map((hotel) => (
                <div
                  className="hotel-card"
                  key={hotel.id}
                  onClick={() => setSelectedHotel(hotel)}
                >
                  <img src={resolveImageUrl(hotel.image)} alt={hotel.name} />

                  <div className="hotel-details">
                    <h3>{hotel.name}</h3>
                    <p>{hotel.description}</p>
                    <p>📍 {hotel.location}</p>
                    <h3>₹{hotel.price} / night</h3>
                    <p>Latitude: {hotel.latitude}</p>
                    <p>Longitude: {hotel.longitude}</p>

                    {manageMode && (
                      <div className="hotel-actions">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditHotel(hotel);
                          }}
                        >
                          Edit
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteHotel(hotel.id);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      ) : (
        <section className="hotel-detail-page">
          <button onClick={() => setSelectedHotel(null)}>
            ← Back to Hotels
          </button>

          <h2>{selectedHotel.name}</h2>

          <img
            className="modal-hotel-image"
            src={resolveImageUrl(selectedHotel.image)}
            alt={selectedHotel.name}
          />

          <p><strong>Description:</strong> {selectedHotel.description}</p>
          <p><strong>Price:</strong> ₹{selectedHotel.price} / night</p>
          <p><strong>Location:</strong> {selectedHotel.location}</p>
          <p><strong>Latitude:</strong> {selectedHotel.latitude}</p>
          <p><strong>Longitude:</strong> {selectedHotel.longitude}</p>

          <h3>Hotel Location Map</h3>

          <iframe
            className="hotel-map"
            title={`Map showing ${selectedHotel.name}`}
            src={`https://www.google.com/maps?q=${selectedHotel.latitude},${selectedHotel.longitude}&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </section>
      )}

      {/* HOTEL FORM */}
      {showForm && (
        <section className="hotel-form">
          <h2>
            {editHotelId ? 'Update Hotel' : 'Add New Hotel'}
          </h2>

          <input
            type="text"
            placeholder="Hotel Name"
            value={hotelName}
            onChange={(e) => setHotelName(e.target.value)}
          />

          <textarea
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <input
            type="number"
            placeholder="Price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />

          <input
            type="number"
            placeholder="Latitude"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
          />

          <input
            type="number"
            placeholder="Longitude"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
          />

          <input
            type="file"
            accept="image/*"
            onChange={handleImageChange}
          />

          {image && (
            <div>
              <p>Image Preview:</p>
              <img
                src={resolveImageUrl(image)}
                alt="Hotel Preview"
                style={{
                  width: '250px',
                  height: '150px',
                  objectFit: 'cover',
                  borderRadius: '10px',
                }}
              />
            </div>
          )}

          <input
            type="text"
            placeholder="Hotel Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />

          <button
            onClick={
              editHotelId ? handleUpdateHotel : handleSaveHotel
            }
          >
            {editHotelId ? 'Update Hotel' : 'Save Hotel'}
          </button>

          <button
            onClick={() => {
              clearForm();
              setShowForm(false);
            }}
          >
            Close Form
          </button>
        </section>
      )}

      {/* CONTACT DETAILS */}
      <section className="contact-section">
        <h2>Contact Us</h2>
        <p>We are here to help you plan your perfect stay.</p>

        <div className="contact-details">
          <div>
            <h3>📞 Phone</h3>
            <p>+91 98765 43210</p>
          </div>

          <div>
            <h3>✉️ Email</h3>
            <p>grandstay@example.com</p>
          </div>

          <div>
            <h3>📍 Address</h3>
            <p>Namakkal, Tamil Nadu, India</p>
          </div>

          <div>
            <h3>🕒 Customer Support</h3>
            <p>Monday – Saturday, 9 AM – 6 PM</p>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer>
        <p>© 2026 GrandStay Hotels | Your Comfort, Our Priority</p>
      </footer>

    </div>
  );
}

export default App;
